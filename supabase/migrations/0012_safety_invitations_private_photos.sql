-- TÉCAP 0012 — safety, invitations, private photos, hardening.
--
-- Written locally and NOT applied to any remote project. Apply after 0011 (see
-- supabase/verify.md for the order and the post-apply checks).
--
-- What it does
--   A. Blocking and reporting go through RPCs; blocks hide profiles, messages, matches,
--      statuses and photos in both directions.
--   B. "On se capte ce soir ?" invitations go through RPCs (send / respond / expire / list):
--      one pending invitation per match, idempotent sends, receiver-only answers, expiry.
--   C. Evening statuses: ephemeral (max 12 h), volunteered, visible only to same-city people who
--      are not blocked and have not hidden their profile.
--   D. Photos: both buckets are private. Matched people keep seeing each other's photos.
--      A profile can only point at a file in its own private folder.
--   E. Generic zone waitlist (Saint-Brieuc / Guingamp / any launch area), alongside the old
--      Rennes RPCs which are left untouched.
--   F. Account deletion RPC, read-only quota table, no anonymous access to private RPCs.
--
-- Data changes: older duplicate pending invitations are marked expired (needed for the
-- one-pending-per-match index). Nothing else is rewritten or deleted.

-- ---------------------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------------------

-- True when either person blocked the other. It answers only for the signed-in person, so it
-- cannot be used to probe whether two strangers blocked each other.
create or replace function public.is_blocked_pair(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and auth.uid() in (p_a, p_b)
    and exists (
      select 1 from public.blocks b
      where (b.blocker_id = p_a and b.blocked_id = p_b)
         or (b.blocker_id = p_b and b.blocked_id = p_a)
    );
$$;
revoke all on function public.is_blocked_pair(uuid, uuid) from public, anon;
grant execute on function public.is_blocked_pair(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------
-- Fix: record_swipe (0009) failed on every valid swipe with "column reference "target_id" is
-- ambiguous" (parameter vs swipes.target_id). Same behaviour as 0009, with qualified names, plus
-- a concurrent double gesture resolves to "already_recorded" instead of a unique violation.
-- ---------------------------------------------------------------------------------------
create or replace function public.record_swipe(target_id uuid, direction text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := auth.uid();
  actor_profile public.profiles%rowtype;
  existing_direction text;
  likes_used_count integer;
  premium_active boolean;
  matched_match_id uuid;
begin
  if actor is null then
    return jsonb_build_object('allowed', false, 'matched', false, 'reason', 'unauthorized');
  end if;
  if record_swipe.target_id is null or record_swipe.target_id = actor
     or record_swipe.direction not in ('like', 'pass') then
    return jsonb_build_object('allowed', false, 'matched', false, 'reason', 'invalid_target');
  end if;
  -- Serializes one person's swipes, so the quota below cannot be raced.
  select * into actor_profile from public.profiles where id = actor for update;
  if not found or actor_profile.role <> 'user' or not actor_profile.is_18_plus_verified then
    return jsonb_build_object('allowed', false, 'matched', false, 'reason', 'profile_incomplete');
  end if;
  if not exists (
       select 1 from public.profiles p
       where p.id = record_swipe.target_id and p.role = 'user'
         and p.is_18_plus_verified and p.discover_visible) then
    return jsonb_build_object('allowed', false, 'matched', false, 'reason', 'profile_not_found');
  end if;
  if exists (select 1 from public.blocks b
             where (b.blocker_id = actor and b.blocked_id = record_swipe.target_id)
                or (b.blocker_id = record_swipe.target_id and b.blocked_id = actor)) then
    return jsonb_build_object('allowed', false, 'matched', false, 'reason', 'blocked');
  end if;
  select s.direction into existing_direction from public.swipes s
    where s.actor_id = actor and s.target_id = record_swipe.target_id;
  if existing_direction is not null then
    select m.id into matched_match_id from public.matches m
      where m.user_a = least(actor, record_swipe.target_id)
        and m.user_b = greatest(actor, record_swipe.target_id);
    return jsonb_build_object('allowed', true, 'matched', matched_match_id is not null,
      'match_id', matched_match_id, 'reason', 'already_recorded');
  end if;

  if record_swipe.direction = 'like' then
    select exists (select 1 from public.purchases p
      where p.user_id = actor and p.status = 'active'
        and p.product_id ilike '%premium%'
        and (p.expires_at is null or p.expires_at > now())) into premium_active;
    select count(*)::integer into likes_used_count from public.swipes s
      where s.actor_id = actor and s.direction = 'like'
        and s.created_at > now() - interval '24 hours';
    if not coalesce(premium_active, false) and likes_used_count >= 25 then
      return jsonb_build_object('allowed', false, 'matched', false, 'reason', 'daily_limit');
    end if;
  end if;

  begin
    insert into public.swipes (actor_id, target_id, direction)
      values (actor, record_swipe.target_id, record_swipe.direction);
  exception when unique_violation then
    select m.id into matched_match_id from public.matches m
      where m.user_a = least(actor, record_swipe.target_id)
        and m.user_b = greatest(actor, record_swipe.target_id);
    return jsonb_build_object('allowed', true, 'matched', matched_match_id is not null,
      'match_id', matched_match_id, 'reason', 'already_recorded');
  end;
  select m.id into matched_match_id from public.matches m
    where m.user_a = least(actor, record_swipe.target_id)
      and m.user_b = greatest(actor, record_swipe.target_id);
  return jsonb_build_object('allowed', true, 'matched', matched_match_id is not null,
    'match_id', matched_match_id, 'reason', 'recorded');
end;
$$;
revoke all on function public.record_swipe(uuid, text) from public, anon;
grant execute on function public.record_swipe(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------
-- A. Blocking and reporting
-- ---------------------------------------------------------------------------------------

create or replace function public.block_profile(p_target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'auth required' using errcode = '42501'; end if;
  if p_target is null or p_target = actor
     or not exists (select 1 from public.profiles where id = p_target) then
    raise exception 'profile unavailable' using errcode = '22023';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (actor, p_target)
    on conflict do nothing;
  -- A pending invitation between the two must not survive the block.
  update public.catch_tonight_requests
     set status = 'expired', responded_at = now()
   where status = 'pending'
     and ((sender_id = actor and receiver_id = p_target)
       or (sender_id = p_target and receiver_id = actor));
end;
$$;

create or replace function public.unblock_profile(p_target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'auth required' using errcode = '42501'; end if;
  delete from public.blocks where blocker_id = actor and blocked_id = p_target;
end;
$$;

create or replace function public.report_profile(
  p_target uuid,
  p_reason text,
  p_details text default null,
  p_message_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare actor uuid := auth.uid(); recent integer; new_id uuid;
begin
  if actor is null then raise exception 'auth required' using errcode = '42501'; end if;
  if p_target is null or p_target = actor or p_reason is null
     or p_reason not in ('spam', 'harassment', 'fake_profile', 'inappropriate_content',
                         'underage', 'safety', 'other')
     or char_length(coalesce(p_details, '')) > 1000
     or not exists (select 1 from public.profiles where id = p_target) then
    raise exception 'invalid report' using errcode = '22023';
  end if;
  if p_message_id is not null and not exists (
       select 1 from public.messages msg
       join public.matches m on m.id = msg.match_id
       where msg.id = p_message_id and msg.sender_id = p_target
         and (m.user_a = actor or m.user_b = actor)) then
    raise exception 'invalid report' using errcode = '22023';
  end if;
  select count(*)::integer into recent from public.reports
    where reporter_id = actor and created_at > now() - interval '24 hours';
  if recent >= 20 then
    raise exception 'too many reports' using errcode = '54000';
  end if;
  insert into public.reports (reporter_id, reported_user_id, message_id, reason, details)
    values (actor, p_target, p_message_id, p_reason, nullif(btrim(coalesce(p_details, '')), ''))
    returning id into new_id;
  return new_id;
end;
$$;

-- Writes only through the RPCs above; reads stay owner-scoped.
drop policy if exists blocks_self on public.blocks;
drop policy if exists blocks_self_read on public.blocks;
create policy blocks_self_read on public.blocks
  for select to authenticated using (blocker_id = auth.uid());
revoke insert, update, delete on public.blocks from authenticated;

drop policy if exists reports_self_insert on public.reports;
revoke insert, update, delete on public.reports from authenticated;

-- Blocks hide existing conversations, matches and unread counts in both directions.
drop policy if exists matches_member_read on public.matches;
create policy matches_member_read on public.matches
  for select to authenticated using (
    (user_a = auth.uid() or user_b = auth.uid())
    and not public.is_blocked_pair(user_a, user_b)
  );

drop policy if exists conversations_member_read on public.conversations;
create policy conversations_member_read on public.conversations
  for select to authenticated using (
    exists (select 1 from public.matches m
            where m.id = match_id
              and (m.user_a = auth.uid() or m.user_b = auth.uid())
              and not public.is_blocked_pair(m.user_a, m.user_b))
  );

drop policy if exists messages_member_read on public.messages;
create policy messages_member_read on public.messages
  for select to authenticated using (
    exists (select 1 from public.matches m
            where m.id = match_id
              and (m.user_a = auth.uid() or m.user_b = auth.uid())
              and not public.is_blocked_pair(m.user_a, m.user_b))
  );

create or replace function public.get_unread_message_count()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer from public.messages msg
  join public.matches m on m.id = msg.match_id
  where auth.uid() is not null and msg.sender_id <> auth.uid() and msg.read_at is null
    and (m.user_a = auth.uid() or m.user_b = auth.uid())
    and not public.is_blocked_pair(m.user_a, m.user_b);
$$;

create index if not exists messages_unread_idx on public.messages (match_id) where read_at is null;

-- ---------------------------------------------------------------------------------------
-- B. Invitations "On se capte ce soir ?"
-- ---------------------------------------------------------------------------------------

alter table public.catch_tonight_requests add column if not exists client_request_id uuid;

-- Keep only the newest pending invitation per match so the unique index can be created.
update public.catch_tonight_requests r
   set status = 'expired', responded_at = coalesce(r.responded_at, now())
 where r.status = 'pending'
   and r.match_id is not null
   and r.id <> (
     select r2.id from public.catch_tonight_requests r2
     where r2.match_id = r.match_id and r2.status = 'pending'
     order by r2.created_at desc, r2.id desc limit 1
   );

create unique index if not exists catch_requests_sender_client_uq
  on public.catch_tonight_requests (sender_id, client_request_id)
  where client_request_id is not null;
create unique index if not exists catch_requests_one_pending_per_match_uq
  on public.catch_tonight_requests (match_id)
  where status = 'pending';

drop policy if exists catch_requests_member_read on public.catch_tonight_requests;
create policy catch_requests_member_read on public.catch_tonight_requests
  for select to authenticated using (
    (sender_id = auth.uid() or receiver_id = auth.uid())
    and not public.is_blocked_pair(sender_id, receiver_id)
  );
drop policy if exists catch_requests_sender_insert on public.catch_tonight_requests;
drop policy if exists catch_requests_member_update on public.catch_tonight_requests;
revoke insert, update, delete on public.catch_tonight_requests from authenticated;

create or replace function public.send_catch_request(
  p_match_id uuid,
  p_intent text,
  p_venue text default null,
  p_time_option text default null,
  p_message text default null,
  p_client_request_id uuid default null
)
returns public.catch_tonight_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := auth.uid();
  the_match public.matches%rowtype;
  saved public.catch_tonight_requests%rowtype;
begin
  if actor is null then raise exception 'auth required' using errcode = '42501'; end if;
  if p_match_id is null
     or p_intent is null or p_intent not in ('verre', 'manger', 'concert', 'club', 'improviser')
     or char_length(coalesce(p_venue, '')) > 120
     or char_length(coalesce(p_time_option, '')) > 60
     or char_length(coalesce(p_message, '')) > 280 then
    raise exception 'invalid invitation' using errcode = '22023';
  end if;
  select * into the_match from public.matches
    where id = p_match_id and (user_a = actor or user_b = actor);
  if not found or public.is_blocked_pair(the_match.user_a, the_match.user_b) then
    raise exception 'conversation unavailable' using errcode = '42501';
  end if;

  -- A retry with the same key returns the invitation that was already stored.
  if p_client_request_id is not null then
    select * into saved from public.catch_tonight_requests
      where sender_id = actor and client_request_id = p_client_request_id;
    if found then
      if saved.match_id is distinct from p_match_id then
        raise exception 'idempotency key reused for another match' using errcode = '22023';
      end if;
      return saved;
    end if;
  end if;

  update public.catch_tonight_requests
     set status = 'expired', responded_at = now()
   where match_id = p_match_id and status = 'pending' and expires_at <= now();

  begin
    insert into public.catch_tonight_requests
      (match_id, sender_id, receiver_id, intent, venue_optional, time_option,
       message_optional, client_request_id)
    values
      (p_match_id, actor,
       case when the_match.user_a = actor then the_match.user_b else the_match.user_a end,
       p_intent, nullif(btrim(coalesce(p_venue, '')), ''),
       nullif(btrim(coalesce(p_time_option, '')), ''),
       nullif(btrim(coalesce(p_message, '')), ''), p_client_request_id)
    returning * into saved;
  exception when unique_violation then
    raise exception 'an invitation is already pending for this match' using errcode = '23505';
  end;
  return saved;
end;
$$;

create or replace function public.respond_to_catch_request(
  p_request_id uuid,
  p_status text,
  p_alternative_message text default null
)
returns public.catch_tonight_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := auth.uid();
  req public.catch_tonight_requests%rowtype;
begin
  if actor is null then raise exception 'auth required' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('accepted', 'declined', 'alternative')
     or (p_status = 'alternative'
         and char_length(btrim(coalesce(p_alternative_message, ''))) not between 1 and 280) then
    raise exception 'invalid answer' using errcode = '22023';
  end if;
  select * into req from public.catch_tonight_requests where id = p_request_id for update;
  -- Same error whether the invitation does not exist or is not addressed to this person.
  if not found or req.receiver_id <> actor
     or public.is_blocked_pair(req.sender_id, req.receiver_id) then
    raise exception 'invitation unavailable' using errcode = '42501';
  end if;
  -- Answering again with the same status is a safe retry.
  if req.status = p_status then return req; end if;
  if req.status <> 'pending' then
    raise exception 'invitation already answered' using errcode = '22023';
  end if;
  if req.expires_at <= now() then
    update public.catch_tonight_requests
       set status = 'expired', responded_at = now()
     where id = req.id returning * into req;
    return req;
  end if;
  update public.catch_tonight_requests
     set status = p_status,
         responded_at = now(),
         alternative_message_optional =
           case when p_status = 'alternative' then btrim(p_alternative_message) else null end
   where id = req.id returning * into req;
  return req;
end;
$$;

-- Reads go through row-level security; "expired" is computed so a stale pending row is never
-- shown as answerable even before the cleanup job ran.
create or replace function public.list_catch_requests(p_match_id uuid default null)
returns table (
  id uuid, match_id uuid, sender_id uuid, receiver_id uuid, intent text,
  venue_optional text, time_option text, message_optional text,
  alternative_message_optional text, status text, expires_at timestamptz,
  created_at timestamptz, responded_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select r.id, r.match_id, r.sender_id, r.receiver_id, r.intent, r.venue_optional,
    r.time_option, r.message_optional, r.alternative_message_optional,
    case when r.status = 'pending' and r.expires_at <= now() then 'expired' else r.status end,
    r.expires_at, r.created_at, r.responded_at
  from public.catch_tonight_requests r
  where p_match_id is null or r.match_id = p_match_id
  order by r.created_at desc
  limit 50;
$$;

create or replace function public.expire_catch_requests()
returns integer
language sql
security definer
set search_path = public
as $$
  with changed as (
    update public.catch_tonight_requests
       set status = 'expired', responded_at = coalesce(responded_at, now())
     where status = 'pending' and expires_at <= now()
     returning id
  )
  select count(*)::integer from changed;
$$;

-- ---------------------------------------------------------------------------------------
-- C. Evening statuses: volunteered, ephemeral, scoped
-- ---------------------------------------------------------------------------------------

create or replace function public.can_view_status(p_owner uuid, p_status_city text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and p_owner <> auth.uid()
    and exists (
      select 1
      from public.profiles viewer
      join public.profiles owner_profile on owner_profile.id = p_owner
      where viewer.id = auth.uid()
        and viewer.city = p_status_city
        and owner_profile.discover_visible
        and not public.is_blocked_pair(p_owner, auth.uid())
    );
$$;
revoke all on function public.can_view_status(uuid, text) from public, anon;
grant execute on function public.can_view_status(uuid, text) to authenticated;

drop policy if exists statuses_city_read on public.evening_statuses;
drop policy if exists statuses_self_write on public.evening_statuses;
drop policy if exists statuses_read on public.evening_statuses;
drop policy if exists statuses_insert_own on public.evening_statuses;
drop policy if exists statuses_update_own on public.evening_statuses;
drop policy if exists statuses_delete_own on public.evening_statuses;
drop policy if exists statuses_staff_all on public.evening_statuses;

create policy statuses_read on public.evening_statuses
  for select to authenticated using (
    user_id = auth.uid()
    or (expires_at > now() and public.can_view_status(user_id, city))
  );
create policy statuses_insert_own on public.evening_statuses
  for insert to authenticated with check (
    user_id = auth.uid()
    and expires_at > now() and expires_at <= now() + interval '12 hours'
  );
create policy statuses_update_own on public.evening_statuses
  for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and expires_at > now() and expires_at <= now() + interval '12 hours'
  );
create policy statuses_delete_own on public.evening_statuses
  for delete to authenticated using (user_id = auth.uid());
create policy statuses_staff_all on public.evening_statuses
  for all to authenticated
  using (public.is_staff_or_admin()) with check (public.is_staff_or_admin());

-- ---------------------------------------------------------------------------------------
-- D. Photos: private buckets, own-folder paths only
-- ---------------------------------------------------------------------------------------

-- The 0011 bucket was public. Switch it to private and retire its owner-only policies; the app
-- now uses the private `profile-photos` bucket from 0009. Files already uploaded to the old
-- bucket are no longer reachable by public URL and must be re-uploaded (see verify.md).
update storage.buckets set public = false where id = 'tecap-profile-photos';
drop policy if exists tecap_profile_photos_insert_own on storage.objects;
drop policy if exists tecap_profile_photos_update_own on storage.objects;
drop policy if exists tecap_profile_photos_delete_own on storage.objects;

-- Matched people keep seeing each other's photos even if one later hides from discovery.
create or replace function public.can_view_profile_media(p_owner_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.profiles owner_profile
    join public.profiles viewer on viewer.id = auth.uid()
    where owner_profile.id::text = p_owner_id
      and (
        owner_profile.id = auth.uid()
        or (
          not public.is_blocked_pair(owner_profile.id, auth.uid())
          and (
            exists (
              select 1 from public.matches m
              where m.user_a = least(owner_profile.id, auth.uid())
                and m.user_b = greatest(owner_profile.id, auth.uid())
            )
            or (
              owner_profile.discover_visible
              and owner_profile.city_slug is not null
              and owner_profile.city_slug = viewer.city_slug
            )
          )
        )
      )
  );
$$;

-- A client can only point its profile at a file inside its own private folder. This blocks
-- third-party image URLs (tracking pixels shown to other people). Service-role writes such as
-- the development seed are not restricted.
create or replace function public.guard_profile_avatar_path()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is null or auth.role() = 'service_role' then return new; end if;
  if new.avatar_path is not null
     and (tg_op = 'INSERT' or new.avatar_path is distinct from old.avatar_path) then
    if new.avatar_path not like new.id::text || '/%' or position('..' in new.avatar_path) > 0 then
      raise exception 'avatar path must be a file in your own private folder'
        using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_guard_avatar_path on public.profiles;
create trigger profiles_guard_avatar_path
  before insert or update on public.profiles
  for each row execute function public.guard_profile_avatar_path();

-- ---------------------------------------------------------------------------------------
-- E. Generic zone waitlist (the Rennes RPCs from 0008 stay as they are)
-- ---------------------------------------------------------------------------------------

alter table public.launch_areas
  add column if not exists waitlist_threshold integer not null default 500
  check (waitlist_threshold > 0);

create or replace function public.get_zone_waitlist_status(p_city_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare area public.launch_areas%rowtype; waiting bigint;
begin
  select * into area from public.launch_areas where slug = p_city_slug;
  if not found then raise exception 'unknown zone' using errcode = '22023'; end if;
  select count(*) into waiting from public.preinscriptions where lower(city) = lower(area.name);
  return jsonb_build_object(
    'citySlug', area.slug,
    'cityName', area.name,
    'count', waiting,
    'threshold', area.waitlist_threshold,
    'cityOpen', area.is_open or waiting >= area.waitlist_threshold
  );
end;
$$;

create or replace function public.join_zone_waitlist(
  p_city_slug text,
  p_first_name text,
  p_age smallint,
  p_email text,
  p_consent boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  area public.launch_areas%rowtype;
  normalized_email text := lower(btrim(coalesce(p_email, '')));
  waiting bigint;
begin
  select * into area from public.launch_areas where slug = p_city_slug;
  if not found then raise exception 'unknown zone' using errcode = '22023'; end if;
  if p_consent is distinct from true then
    raise exception 'consent is required' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_first_name, ''))) not between 1 and 40 then
    raise exception 'invalid first name' using errcode = '22023';
  end if;
  if p_age is null or p_age < 18 or p_age > 120 then
    raise exception 'waitlist is for adults only' using errcode = '22023';
  end if;
  if normalized_email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' then
    raise exception 'invalid email' using errcode = '22023';
  end if;
  insert into public.preinscriptions (first_name, age, email, city, source)
    values (btrim(p_first_name), p_age, normalized_email, area.name, 'mobile_waitlist')
    on conflict (email) do nothing;
  select count(*) into waiting from public.preinscriptions where lower(city) = lower(area.name);
  if waiting >= area.waitlist_threshold and not area.is_open then
    update public.launch_areas set is_open = true where slug = area.slug;
    area.is_open := true;
  end if;
  return jsonb_build_object(
    'citySlug', area.slug,
    'cityName', area.name,
    'count', waiting,
    'threshold', area.waitlist_threshold,
    'cityOpen', area.is_open
  );
end;
$$;

-- ---------------------------------------------------------------------------------------
-- F. Account deletion, quota table, function grants
-- ---------------------------------------------------------------------------------------

-- Deletes the signed-in person's auth user; profile, swipes, matches, messages, statuses,
-- invitations, notifications, tokens and purchases cascade. The app removes the person's
-- storage files first (storage objects are not deleted from SQL).
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'auth required' using errcode = '42501'; end if;
  delete from auth.users where id = actor;
end;
$$;

-- The 24 h like quota is counted from `swipes` (0009). This legacy table is now read-only.
drop policy if exists likes_usage_self on public.likes_usage;
drop policy if exists likes_usage_self_read on public.likes_usage;
create policy likes_usage_self_read on public.likes_usage
  for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.likes_usage from authenticated;

-- Explicit grants for the new functions: signed-in people only, never anonymous.
do $$
declare fn text;
begin
  foreach fn in array array[
    'public.block_profile(uuid)',
    'public.unblock_profile(uuid)',
    'public.report_profile(uuid, text, text, uuid)',
    'public.send_catch_request(uuid, text, text, text, text, uuid)',
    'public.respond_to_catch_request(uuid, text, text)',
    'public.list_catch_requests(uuid)',
    'public.delete_own_account()'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end;
$$;

-- Cleanup jobs are for the service role only.
revoke all on function public.expire_catch_requests() from public, anon, authenticated;
grant execute on function public.expire_catch_requests() to service_role;
revoke all on function public.expire_evening_statuses() from public, anon, authenticated;
grant execute on function public.expire_evening_statuses() to service_role;

revoke all on function public.get_zone_waitlist_status(text) from public;
revoke all on function public.join_zone_waitlist(text, text, smallint, text, boolean) from public;
grant execute on function public.get_zone_waitlist_status(text) to anon, authenticated;
grant execute on function public.join_zone_waitlist(text, text, smallint, text, boolean)
  to anon, authenticated;

-- Supabase grants EXECUTE to `anon` on every new function by default, which `revoke ... from
-- public` does not undo. No SECURITY DEFINER function except the public waitlist ones may be
-- called anonymously.
do $$
declare fn record;
begin
  for fn in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
      and p.proname not in ('get_rennes_waitlist_status', 'join_rennes_waitlist',
                            'get_zone_waitlist_status', 'join_zone_waitlist')
  loop
    execute format('revoke execute on function %s from anon', fn.signature);
  end loop;
end;
$$;
