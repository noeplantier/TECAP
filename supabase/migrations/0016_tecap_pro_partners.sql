-- TÉCAP 0016 — TÉCAP PRO: partner venues, their events and exclusive offers.
--
-- Written locally and NOT applied to any remote project. Apply after 0015 (see verify.md).
-- Additive, except one deliberate security fix: the `partner` role no longer counts as staff.
--
-- Access model
--   * A partner is a profile with role = 'partner' AND a row in venue_members. Only an admin
--     (admin_create_venue / admin_add_venue_member) or the service role can create that link.
--   * A partner edits only the venues they are a member of. They cannot change the plan, the
--     publication or the spotlight of a venue (admin only): the plan is stored as a label and
--     nothing is gated by it.
--   * Partners get no access to individual users: no profile, location, message or status. The
--     only user-facing output is get_partner_feed(), which returns venue content only.

-- ---------------------------------------------------------------------------------------
-- 1. `partner` is not staff. Staff powers (all events, all points of interest, all profiles)
--    stay with admin and staff. Pass scanning keeps its own role check in scan_pass().
-- ---------------------------------------------------------------------------------------
create or replace function public.is_staff_or_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'staff'));
$$;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

-- The identity guard keeps blocking role changes from clients; only an admin running one of the
-- functions below (which set a transaction-local flag) may change a role.
create or replace function public.guard_profile_identity_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is null or auth.role() = 'service_role' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.id <> auth.uid() then
      raise exception 'profile owner mismatch' using errcode = '42501';
    end if;
    new.role := 'user';
    new.is_18_plus_verified := new.birth_date <= (current_date - interval '18 years')::date;
  else
    if new.id <> old.id then
      raise exception 'profile id is immutable' using errcode = '42501';
    end if;
    if current_setting('tecap.admin_role_change', true) = 'on' and public.is_platform_admin() then
      null; -- role assigned by an admin function
    else
      new.role := old.role;
    end if;
    new.is_18_plus_verified := old.is_18_plus_verified;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------
-- 2. Venues
-- ---------------------------------------------------------------------------------------
do $$ begin
  create type public.venue_plan as enum ('launch', 'premium', 'evenings');
exception when duplicate_object then null; end $$;

create table if not exists public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  city_slug text not null references public.launch_areas(slug),
  description text not null default '' check (char_length(description) <= 1000),
  address text not null default '' check (char_length(address) <= 200),
  hours text not null default '' check (char_length(hours) <= 400),
  vibe text not null default '' check (char_length(vibe) <= 80),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 6),
  -- Label only (Partenaire Lancement / Premium / Soirées). Set by an admin; not enforced anywhere.
  plan public.venue_plan,
  -- Admin moderation: a venue is visible to users only once an admin published it.
  is_published boolean not null default false,
  -- Admin-set spotlight: the only thing that shows the "Sponsorisé" label.
  is_promoted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists venues_city_published_idx on public.venues (city_slug, is_published);

create table if not exists public.venue_members (
  venue_id uuid not null references public.venues(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (venue_id, user_id)
);
create index if not exists venue_members_user_idx on public.venue_members (user_id);

alter table public.venues enable row level security;
alter table public.venue_members enable row level security;

create or replace function public.is_venue_member(p_venue uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1
    from public.venue_members m
    join public.profiles p on p.id = m.user_id
    where m.venue_id = p_venue and m.user_id = auth.uid() and p.role = 'partner'
  );
$$;
revoke all on function public.is_venue_member(uuid) from public, anon;
grant execute on function public.is_venue_member(uuid) to authenticated;

-- Same check for a storage folder name, false (not an error) when it is not a uuid.
create or replace function public.is_venue_member_text(p_venue text)
returns boolean language sql stable security definer set search_path = public as $$
  select p_venue ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and public.is_venue_member(p_venue::uuid);
$$;
revoke all on function public.is_venue_member_text(text) from public, anon;
grant execute on function public.is_venue_member_text(text) to authenticated;

drop policy if exists venues_read on public.venues;
create policy venues_read on public.venues for select to authenticated
  using (is_published or public.is_venue_member(id) or public.is_staff_or_admin());
drop policy if exists venues_member_update on public.venues;
create policy venues_member_update on public.venues for update to authenticated
  using (public.is_venue_member(id)) with check (public.is_venue_member(id));
drop policy if exists venues_staff_write on public.venues;
create policy venues_staff_write on public.venues for all to authenticated
  using (public.is_staff_or_admin()) with check (public.is_staff_or_admin());

drop policy if exists venue_members_read on public.venue_members;
create policy venue_members_read on public.venue_members for select to authenticated
  using (user_id = auth.uid() or public.is_staff_or_admin());
revoke insert, update, delete on public.venue_members from authenticated;

-- Partners may only edit the descriptive fields of their own venue.
create or replace function public.guard_venue_fields()
returns trigger language plpgsql security definer set search_path = public as $$
declare bad_path text;
begin
  new.updated_at := now();
  if auth.uid() is null or auth.role() = 'service_role' or public.is_staff_or_admin() then
    return new;
  end if;
  new.id := old.id;
  new.city_slug := old.city_slug;
  new.plan := old.plan;
  new.is_published := old.is_published;
  new.is_promoted := old.is_promoted;
  new.created_at := old.created_at;
  select p into bad_path from unnest(new.photo_paths) p where p not like old.id::text || '/%' limit 1;
  if bad_path is not null then
    raise exception 'venue photo outside its own folder' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_venue_fields() from public, anon, authenticated;
drop trigger if exists venues_guard_fields on public.venues;
create trigger venues_guard_fields before update on public.venues
  for each row execute function public.guard_venue_fields();

-- Venue photos: marketing material shown to everyone, so a public bucket; writes only by members,
-- in the folder named after the venue id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('venue-photos', 'venue-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']::text[])
on conflict (id) do nothing;

drop policy if exists venue_photos_insert on storage.objects;
create policy venue_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'venue-photos' and public.is_venue_member_text((storage.foldername(name))[1]));
drop policy if exists venue_photos_update on storage.objects;
create policy venue_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'venue-photos' and public.is_venue_member_text((storage.foldername(name))[1]))
  with check (bucket_id = 'venue-photos' and public.is_venue_member_text((storage.foldername(name))[1]));
drop policy if exists venue_photos_delete on storage.objects;
create policy venue_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'venue-photos' and public.is_venue_member_text((storage.foldername(name))[1]));

-- ---------------------------------------------------------------------------------------
-- 3. Events published by venues
-- ---------------------------------------------------------------------------------------
alter table public.events add column if not exists venue_id uuid references public.venues(id) on delete cascade;
alter table public.events add column if not exists description text not null default '' check (char_length(description) <= 1000);
create index if not exists events_venue_idx on public.events (venue_id, starts_at);

-- An event of a venue always carries that venue's name and city, whatever the client sent.
create or replace function public.sync_event_venue()
returns trigger language plpgsql security definer set search_path = public as $$
declare v public.venues%rowtype; area_name text;
begin
  if new.venue_id is null then return new; end if;
  select * into v from public.venues where id = new.venue_id;
  select name into area_name from public.launch_areas where slug = v.city_slug;
  new.venue := v.name;
  new.city := coalesce(area_name, new.city);
  if char_length(btrim(new.name)) not between 2 and 120 then
    raise exception 'event name must have 2 to 120 characters' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function public.sync_event_venue() from public, anon, authenticated;
drop trigger if exists events_sync_venue on public.events;
create trigger events_sync_venue before insert or update on public.events
  for each row execute function public.sync_event_venue();

-- Users see an event only if its venue (when it has one) is published.
drop policy if exists events_public_read on public.events;
create policy events_public_read on public.events for select to authenticated
  using (
    (is_published and (venue_id is null or exists (
       select 1 from public.venues v where v.id = events.venue_id and v.is_published)))
    or public.is_staff_or_admin()
  );
drop policy if exists events_partner_read on public.events;
create policy events_partner_read on public.events for select to authenticated
  using (venue_id is not null and public.is_venue_member(venue_id));
drop policy if exists events_partner_insert on public.events;
create policy events_partner_insert on public.events for insert to authenticated
  with check (venue_id is not null and public.is_venue_member(venue_id));
drop policy if exists events_partner_update on public.events;
create policy events_partner_update on public.events for update to authenticated
  using (venue_id is not null and public.is_venue_member(venue_id))
  with check (venue_id is not null and public.is_venue_member(venue_id));
drop policy if exists events_partner_delete on public.events;
create policy events_partner_delete on public.events for delete to authenticated
  using (venue_id is not null and public.is_venue_member(venue_id));

-- ---------------------------------------------------------------------------------------
-- 4. Exclusive offers
-- ---------------------------------------------------------------------------------------
create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 80),
  description text not null default '' check (char_length(description) <= 400),
  valid_from timestamptz not null default now(),
  valid_until timestamptz not null,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint offer_dates check (valid_until > valid_from)
);
create index if not exists offers_venue_idx on public.offers (venue_id, valid_until);
alter table public.offers enable row level security;

drop policy if exists offers_read on public.offers;
create policy offers_read on public.offers for select to authenticated
  using (
    (is_published and valid_until > now() and exists (
       select 1 from public.venues v where v.id = offers.venue_id and v.is_published))
    or public.is_venue_member(venue_id)
    or public.is_staff_or_admin()
  );
drop policy if exists offers_member_write on public.offers;
create policy offers_member_write on public.offers for all to authenticated
  using (public.is_venue_member(venue_id)) with check (public.is_venue_member(venue_id));
drop policy if exists offers_staff_write on public.offers;
create policy offers_staff_write on public.offers for all to authenticated
  using (public.is_staff_or_admin()) with check (public.is_staff_or_admin());

create or replace function public.touch_offer()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end;
$$;
drop trigger if exists offers_touch on public.offers;
create trigger offers_touch before update on public.offers
  for each row execute function public.touch_offer();

-- ---------------------------------------------------------------------------------------
-- 5. What users see: upcoming events and active offers of published venues of a city.
--    SECURITY INVOKER: the policies above decide, and nothing about any user is returned.
-- ---------------------------------------------------------------------------------------
create or replace function public.get_partner_feed(p_city_slug text default 'saint-brieuc')
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'events', coalesce((
      select jsonb_agg(row order by (row ->> 'promoted')::boolean desc, row ->> 'startsAt')
      from (
        select jsonb_build_object(
          'id', e.id, 'name', e.name, 'description', e.description,
          'startsAt', e.starts_at, 'endsAt', e.ends_at,
          'venueId', v.id, 'venueName', v.name, 'promoted', v.is_promoted,
          'photoPath', v.photo_paths[1]) as row
        from public.events e
        join public.venues v on v.id = e.venue_id
        where v.is_published and v.city_slug = p_city_slug
          and e.is_published and e.ends_at > now()
        order by v.is_promoted desc, e.starts_at
        limit 20
      ) q
    ), '[]'::jsonb),
    'offers', coalesce((
      select jsonb_agg(row order by (row ->> 'promoted')::boolean desc, row ->> 'validUntil')
      from (
        select jsonb_build_object(
          'id', o.id, 'title', o.title, 'description', o.description,
          'validUntil', o.valid_until,
          'venueId', v.id, 'venueName', v.name, 'promoted', v.is_promoted,
          'photoPath', v.photo_paths[1]) as row
        from public.offers o
        join public.venues v on v.id = o.venue_id
        where v.is_published and v.city_slug = p_city_slug
          and o.is_published and o.valid_from <= now() and o.valid_until > now()
        order by v.is_promoted desc, o.valid_until
        limit 20
      ) q
    ), '[]'::jsonb)
  );
$$;
revoke all on function public.get_partner_feed(text) from public, anon;
grant execute on function public.get_partner_feed(text) to authenticated;

-- ---------------------------------------------------------------------------------------
-- 6. Admin-only assignment of venues to partners
-- ---------------------------------------------------------------------------------------
create or replace function public.admin_add_venue_member(p_venue uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if not exists (select 1 from public.venues where id = p_venue) then
    raise exception 'unknown venue' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_user and role in ('user', 'partner')) then
    raise exception 'only a regular profile can become a partner' using errcode = '22023';
  end if;
  perform set_config('tecap.admin_role_change', 'on', true);
  update public.profiles set role = 'partner' where id = p_user;
  perform set_config('tecap.admin_role_change', 'off', true);
  insert into public.venue_members (venue_id, user_id) values (p_venue, p_user) on conflict do nothing;
end;
$$;

create or replace function public.admin_create_venue(
  p_name text, p_city_slug text, p_owner uuid, p_plan public.venue_plan default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  insert into public.venues (name, city_slug, plan) values (btrim(p_name), p_city_slug, p_plan)
  returning id into v_id;
  perform public.admin_add_venue_member(v_id, p_owner);
  return v_id;
end;
$$;

create or replace function public.admin_remove_venue_member(p_venue uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  delete from public.venue_members where venue_id = p_venue and user_id = p_user;
  if not exists (select 1 from public.venue_members where user_id = p_user) then
    perform set_config('tecap.admin_role_change', 'on', true);
    update public.profiles set role = 'user' where id = p_user and role = 'partner';
    perform set_config('tecap.admin_role_change', 'off', true);
  end if;
end;
$$;

revoke all on function public.admin_add_venue_member(uuid, uuid) from public, anon;
revoke all on function public.admin_create_venue(text, text, uuid, public.venue_plan) from public, anon;
revoke all on function public.admin_remove_venue_member(uuid, uuid) from public, anon;
grant execute on function public.admin_add_venue_member(uuid, uuid) to authenticated;
grant execute on function public.admin_create_venue(text, text, uuid, public.venue_plan) to authenticated;
grant execute on function public.admin_remove_venue_member(uuid, uuid) to authenticated;
