-- 0023: TÉCAP PRO v1, finitions. Additive, locale, jamais appliquée à distance.
--   * only an owner (or TÉCAP) writes in a venue's folder of the public photo bucket;
--   * a limit on how often a user can change their interest;
--   * what TÉCAP needs to manage a venue's team from the admin screen, never for partners.

-- ---------------------------------------------------------------------------------------
-- 1. Photo and logo files: owners only
-- ---------------------------------------------------------------------------------------
create or replace function public.can_write_venue_folder(p_folder text)
returns boolean language sql stable security definer set search_path = public as $$
  select p_folder ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and (public.is_venue_owner(p_folder::uuid) or public.is_staff_or_admin());
$$;
revoke all on function public.can_write_venue_folder(text) from public, anon;
grant execute on function public.can_write_venue_folder(text) to authenticated;

drop policy if exists venue_photos_insert on storage.objects;
create policy venue_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'venue-photos' and public.can_write_venue_folder((storage.foldername(name))[1]));
drop policy if exists venue_photos_update on storage.objects;
create policy venue_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'venue-photos' and public.can_write_venue_folder((storage.foldername(name))[1]))
  with check (bucket_id = 'venue-photos' and public.can_write_venue_folder((storage.foldername(name))[1]));
drop policy if exists venue_photos_delete on storage.objects;
create policy venue_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'venue-photos' and public.can_write_venue_folder((storage.foldername(name))[1]));

-- ---------------------------------------------------------------------------------------
-- 2. Interest changes: at most 30 a minute per user
-- ---------------------------------------------------------------------------------------
create table if not exists public.interest_throttle (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  window_started timestamptz not null default now(),
  hits integer not null default 1
);
alter table public.interest_throttle enable row level security;
-- No policy: only set_event_interest() reads or writes it.
revoke all on public.interest_throttle from anon, authenticated;

create or replace function public.set_event_interest(p_event uuid, p_kind text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n integer;
begin
  if me is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  if p_kind is not null and p_kind not in ('interested', 'going') then
    raise exception 'kind must be interested or going' using errcode = '22023';
  end if;
  insert into public.interest_throttle as t (user_id) values (me)
  on conflict (user_id) do update set
    hits = case when t.window_started < now() - interval '1 minute' then 1 else t.hits + 1 end,
    window_started = case when t.window_started < now() - interval '1 minute' then now()
                          else t.window_started end
  returning hits into n;
  -- PostgREST answers PT429 with HTTP 429.
  if n > 30 then
    raise exception 'too many changes, try again in a minute' using errcode = 'PT429';
  end if;
  if p_kind is null then
    delete from public.event_interest where user_id = me and event_id = p_event;
    return null;
  end if;
  -- Only an event a user can see, and that is not over.
  if not exists (
    select 1 from public.events e
    where e.id = p_event and e.is_published and e.ends_at > now()
      and (e.venue_id is null or exists (
        select 1 from public.venues v where v.id = e.venue_id and v.is_published))
  ) then
    raise exception 'event not available' using errcode = '22023';
  end if;
  delete from public.event_interest where user_id = me and event_id = p_event and kind <> p_kind;
  insert into public.event_interest (user_id, event_id, kind) values (me, p_event, p_kind)
  on conflict do nothing;
  return p_kind;
end;
$$;
revoke all on function public.set_event_interest(uuid, text) from public, anon;
grant execute on function public.set_event_interest(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------
-- 3. A venue's team, for TÉCAP admins only
-- ---------------------------------------------------------------------------------------
create or replace function public.admin_venue_members(p_venue uuid)
returns table (user_id uuid, first_name text, email text, role text)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
    select m.user_id, p.first_name::text, u.email::text, m.role::text
    from public.venue_members m
    join public.profiles p on p.id = m.user_id
    left join auth.users u on u.id = m.user_id
    where m.venue_id = p_venue
    order by (m.role <> 'owner'), m.created_at;
end;
$$;
revoke all on function public.admin_venue_members(uuid) from public, anon;
grant execute on function public.admin_venue_members(uuid) to authenticated;

-- A venue keeps at least one owner: without one nobody could edit its sheet.
create or replace function public.admin_set_member_role(p_venue uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_role not in ('owner', 'staff') then
    raise exception 'role must be owner or staff' using errcode = '22023';
  end if;
  if p_role = 'staff' and not exists (
    select 1 from public.venue_members
    where venue_id = p_venue and user_id <> p_user and role = 'owner'
  ) then
    raise exception 'a venue needs an owner' using errcode = '22023';
  end if;
  update public.venue_members set role = p_role where venue_id = p_venue and user_id = p_user;
  if not found then
    raise exception 'unknown member' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.admin_set_member_role(uuid, uuid, text) from public, anon;
grant execute on function public.admin_set_member_role(uuid, uuid, text) to authenticated;

-- Removing access follows the same rule: the only owner stays while others depend on them.
create or replace function public.admin_remove_venue_member(p_venue uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if exists (select 1 from public.venue_members
             where venue_id = p_venue and user_id = p_user and role = 'owner')
     and exists (select 1 from public.venue_members where venue_id = p_venue and user_id <> p_user)
     and not exists (select 1 from public.venue_members
                     where venue_id = p_venue and user_id <> p_user and role = 'owner')
  then
    raise exception 'a venue needs an owner' using errcode = '22023';
  end if;
  delete from public.venue_members where venue_id = p_venue and user_id = p_user;
  if not exists (select 1 from public.venue_members where user_id = p_user) then
    perform set_config('tecap.admin_role_change', 'on', true);
    update public.profiles set role = 'user' where id = p_user and role = 'partner';
    perform set_config('tecap.admin_role_change', 'off', true);
  end if;
end;
$$;
revoke all on function public.admin_remove_venue_member(uuid, uuid) from public, anon;
grant execute on function public.admin_remove_venue_member(uuid, uuid) to authenticated;

-- Adds an existing account by e-mail. 'unknown_account' says nothing more than that.
create or replace function public.admin_add_venue_member_by_email(
  p_venue uuid, p_email text, p_role text default 'staff'
) returns text language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_role not in ('owner', 'staff') then
    raise exception 'role must be owner or staff' using errcode = '22023';
  end if;
  select u.id into v_user
  from auth.users u join public.profiles p on p.id = u.id
  where lower(u.email) = lower(btrim(p_email)) and p.role in ('user', 'partner');
  if v_user is null then
    return 'unknown_account';
  end if;
  if exists (select 1 from public.venue_members where venue_id = p_venue and user_id = v_user) then
    return 'already_member';
  end if;
  perform public.admin_add_venue_member(p_venue, v_user);
  if p_role = 'staff' then
    perform public.admin_set_member_role(p_venue, v_user, 'staff');
  end if;
  return 'added';
end;
$$;
revoke all on function public.admin_add_venue_member_by_email(uuid, text, text) from public, anon;
grant execute on function public.admin_add_venue_member_by_email(uuid, text, text) to authenticated;
