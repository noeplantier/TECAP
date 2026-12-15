-- 0022: TÉCAP PRO v1, catalogue et intérêt pour les événements. Additive, local, jamais appliquée à distance.
--
--   * Venues get a category, coordinates (for the map), a logo, public contact details and practical
--     information, and an `entitlements` column that nothing reads yet (room for later plans).
--   * Members of a venue are owner or staff: only an owner edits the venue sheet; staff manage
--     events and offers.
--   * Events get a free "info" line; offers get a type (happy hour, students, free entry, event) and
--     can point to one event of the same venue.
--   * "Ça m'intéresse" / "J'y vais": one state per user and event, written only through
--     set_event_interest(). Counters are an indication of interest, never proof of presence, and
--     only a venue's members and TÉCAP admins read them, as totals.
--
-- Nothing here bills, charges or enforces a plan: no cost field, no payment, no entitlement logic.

-- ---------------------------------------------------------------------------------------
-- 1. Venue sheet
-- ---------------------------------------------------------------------------------------
do $$ begin
  create type public.venue_category as enum ('bar', 'pub', 'club', 'restaurant', 'festival', 'organizer', 'other');
exception when duplicate_object then null; end $$;

alter table public.venues add column if not exists category public.venue_category;
alter table public.venues add column if not exists latitude double precision
  check (latitude between -90 and 90);
alter table public.venues add column if not exists longitude double precision
  check (longitude between -180 and 180);
alter table public.venues add column if not exists logo_path text
  check (logo_path is null or char_length(logo_path) <= 300);
alter table public.venues add column if not exists phone text not null default ''
  check (char_length(phone) <= 30);
-- A link the app opens: http(s) only, so a sheet can never carry a javascript: or data: URL.
alter table public.venues add column if not exists website text not null default ''
  check (website = '' or (char_length(website) <= 200 and website ~* '^https?://[^[:space:]]+$'));
alter table public.venues add column if not exists practical_info text not null default ''
  check (char_length(practical_info) <= 400);
-- Reserved for later plans. Nothing reads or enforces it; only TÉCAP writes it.
alter table public.venues add column if not exists entitlements jsonb not null default '{}'::jsonb
  check (jsonb_typeof(entitlements) = 'object');
do $$ begin
  alter table public.venues add constraint venues_coordinates_pair
    check ((latitude is null) = (longitude is null));
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------------------
-- 2. Owner or staff
-- ---------------------------------------------------------------------------------------
alter table public.venue_members add column if not exists role text not null default 'owner'
  check (role in ('owner', 'staff'));

create or replace function public.is_venue_owner(p_venue uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1
    from public.venue_members m
    join public.profiles p on p.id = m.user_id
    where m.venue_id = p_venue and m.user_id = auth.uid() and m.role = 'owner' and p.role = 'partner'
  );
$$;
revoke all on function public.is_venue_owner(uuid) from public, anon;
grant execute on function public.is_venue_owner(uuid) to authenticated;

-- The sheet is the owner's; events and offers stay open to every member.
drop policy if exists venues_member_update on public.venues;
create policy venues_member_update on public.venues for update to authenticated
  using (public.is_venue_owner(id)) with check (public.is_venue_owner(id));

create or replace function public.admin_set_member_role(p_venue uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_role not in ('owner', 'staff') then
    raise exception 'role must be owner or staff' using errcode = '22023';
  end if;
  update public.venue_members set role = p_role where venue_id = p_venue and user_id = p_user;
  if not found then
    raise exception 'no such member' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.admin_set_member_role(uuid, uuid, text) from public, anon;
grant execute on function public.admin_set_member_role(uuid, uuid, text) to authenticated;

-- Same guard as before, plus: entitlements are TÉCAP's, and the logo stays in the venue's folder.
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
  new.entitlements := old.entitlements;
  new.is_published := old.is_published;
  new.is_promoted := old.is_promoted;
  new.created_at := old.created_at;
  select p into bad_path from unnest(new.photo_paths) p where p not like old.id::text || '/%' limit 1;
  if bad_path is not null then
    raise exception 'venue photo outside its own folder' using errcode = '42501';
  end if;
  if new.logo_path is not null and new.logo_path not like old.id::text || '/%' then
    raise exception 'venue logo outside its own folder' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_venue_fields() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------
-- 3. Events and offers
-- ---------------------------------------------------------------------------------------
alter table public.events add column if not exists info text not null default ''
  check (char_length(info) <= 400);
create index if not exists events_published_start_idx on public.events (starts_at) where is_published;

do $$ begin
  create type public.offer_kind as enum ('happy_hour', 'student', 'free_entry', 'event', 'other');
exception when duplicate_object then null; end $$;
alter table public.offers add column if not exists kind public.offer_kind not null default 'other';
alter table public.offers add column if not exists event_id uuid references public.events(id) on delete set null;

-- An offer may only point to an event of its own venue.
create or replace function public.check_offer_event()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.event_id is not null and not exists (
    select 1 from public.events e where e.id = new.event_id and e.venue_id = new.venue_id
  ) then
    raise exception 'the event does not belong to this venue' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function public.check_offer_event() from public, anon, authenticated;
drop trigger if exists offers_check_event on public.offers;
create trigger offers_check_event before insert or update on public.offers
  for each row execute function public.check_offer_event();

-- ---------------------------------------------------------------------------------------
-- 4. "Ça m'intéresse" / "J'y vais"
-- ---------------------------------------------------------------------------------------
create table if not exists public.event_interest (
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  kind text not null check (kind in ('interested', 'going')),
  created_at timestamptz not null default now(),
  primary key (user_id, event_id, kind)
);
create index if not exists event_interest_event_idx on public.event_interest (event_id, kind);
alter table public.event_interest enable row level security;

drop policy if exists event_interest_read_own on public.event_interest;
create policy event_interest_read_own on public.event_interest for select to authenticated
  using (user_id = auth.uid());
-- Every write goes through set_event_interest(), which keeps one state per user and event.
revoke all on public.event_interest from anon, authenticated;
grant select on public.event_interest to authenticated;

-- p_kind null clears the state. Returns the state that applies afterwards.
create or replace function public.set_event_interest(p_event uuid, p_kind text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  if p_kind is not null and p_kind not in ('interested', 'going') then
    raise exception 'kind must be interested or going' using errcode = '22023';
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

-- Totals per event for the venues the caller belongs to (or all, for TÉCAP admins). No identity.
create or replace function public.get_event_interest_summary(p_venue uuid default null)
returns table (event_id uuid, venue_id uuid, event_name text, starts_at timestamptz,
               interested bigint, going bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_venue is not null and not (public.is_venue_member(p_venue) or public.is_platform_admin()) then
    raise exception 'members only' using errcode = '42501';
  end if;
  return query
    select e.id, e.venue_id, e.name, e.starts_at,
           count(*) filter (where i.kind = 'interested'),
           count(*) filter (where i.kind = 'going')
    from public.events e
    left join public.event_interest i on i.event_id = e.id
    where e.venue_id is not null
      and (p_venue is null or e.venue_id = p_venue)
      and (public.is_venue_member(e.venue_id) or public.is_platform_admin())
    group by e.id
    order by e.starts_at desc;
end;
$$;
revoke all on function public.get_event_interest_summary(uuid) from public, anon;
grant execute on function public.get_event_interest_summary(uuid) to authenticated;
