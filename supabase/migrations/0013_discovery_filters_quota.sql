-- TÉCAP 0013 — discovery filters, readable like quota, coarse private locations.
--
-- Written locally and NOT applied to any remote project. Apply after 0012 (see
-- supabase/verify.md).
--
--   A. get_discover_candidates gains optional age and approximate-distance filters and returns a
--      coarse `distance_band` ("moins de 5 km"…). Coordinates are never returned. The old
--      3-argument signature is dropped (two overloads with defaults would be ambiguous for
--      PostgREST); calls by argument name keep working.
--      Also fixes locations saved without an expiry being ignored since 0010.
--   B. get_like_quota() tells the client how many of the 25 free likes of the rolling 24 h
--      window remain. Enforcement stays in record_swipe.
--   C. Private locations are rounded to about 1 km on write, whoever writes them, and existing
--      rows are rounded too.

-- ---------------------------------------------------------------------------------------
-- A. Discovery with filters
-- ---------------------------------------------------------------------------------------
drop function if exists public.get_discover_candidates(text, integer, timestamptz);

create function public.get_discover_candidates(
  p_city_slug text default null,
  p_limit integer default 20,
  p_cursor timestamptz default null,
  p_min_age integer default null,
  p_max_age integer default null,
  p_max_distance_km numeric default null
)
returns table (
  profile_id uuid,
  first_name text,
  age integer,
  city text,
  city_slug text,
  bio text,
  avatar_path text,
  gender text,
  seeking text,
  score numeric,
  score_reason text,
  status_type text,
  venue text,
  status_expires_at timestamptz,
  cursor_updated_at timestamptz,
  distance_band text
)
language plpgsql
security definer
set search_path = public
as $$
declare actor uuid := auth.uid();
begin
  if actor is null then return; end if;

  return query
  with viewer as (
    select p.id, p.city, p.city_slug, p.gender, p.seeking,
      coalesce(la.initial_radius_km, 15)::numeric as radius_km,
      own_loc.latitude::numeric as lat,
      own_loc.longitude::numeric as lng
    from public.profiles p
    left join public.launch_areas la on la.slug = p.city_slug
    left join public.user_location_private own_loc
      on own_loc.user_id = p.id
      and (own_loc.expires_at is null or own_loc.expires_at > now())
    where p.id = actor and p.role = 'user' and p.is_18_plus_verified
  ), ranked as (
    select p.id as profile_id,
      p.first_name,
      extract(year from age(current_date, p.birth_date))::integer as age,
      p.city, p.city_slug, p.bio, p.avatar_path, p.gender, p.seeking,
      (
        45
        + case when p.city = v.city then 25 else 0 end
        + case when s.user_id is not null then 20 else 0 end
        + case when p.updated_at > now() - interval '7 days' then 10 else 0 end
        + case when distance.km is null then 0
          else greatest(0, 15 - least(15, floor(distance.km))) end
      )::numeric as score,
      case
        when s.user_id is not null then 'Disponible ce soir dans ta zone'
        when distance.km is not null and distance.km <= 5 then 'À moins de 5 km · position volontaire'
        when p.city = v.city then 'Dans ta ville'
        else 'Dans une zone voisine ouverte'
      end as score_reason,
      s.status_type, s.venue, s.expires_at as status_expires_at,
      p.updated_at as cursor_updated_at,
      case
        when distance.km is null then null
        when distance.km <= 5 then 'moins de 5 km'
        when distance.km <= 10 then 'moins de 10 km'
        when distance.km <= 20 then 'moins de 20 km'
        when distance.km <= 50 then 'moins de 50 km'
        else 'plus de 50 km'
      end as distance_band,
      distance.km as km,
      v.lat is not null as viewer_has_location
    from public.profiles p
    cross join viewer v
    left join public.user_location_private candidate_loc
      on candidate_loc.user_id = p.id
      and (candidate_loc.expires_at is null or candidate_loc.expires_at > now())
    cross join lateral (
      select case
        when v.lat is null or v.lng is null
          or candidate_loc.latitude is null or candidate_loc.longitude is null
          then null::numeric
        else 6371::double precision * 2 * asin(sqrt(least(1::double precision, greatest(0::double precision,
          power(sin(radians(candidate_loc.latitude::double precision - v.lat::double precision) / 2), 2)
          + cos(radians(v.lat::double precision)) * cos(radians(candidate_loc.latitude::double precision))
          * power(sin(radians(candidate_loc.longitude::double precision - v.lng::double precision) / 2), 2)
        ))))::numeric
      end as km
    ) distance
    left join lateral (
      select es.user_id, es.status_type, es.venue, es.expires_at
      from public.evening_statuses es
      where es.user_id = p.id and es.expires_at > now()
      order by es.created_at desc
      limit 1
    ) s on true
    where p.id <> actor
      and p.role = 'user'
      and p.is_18_plus_verified
      and p.discover_visible
      and (
        p.city = v.city
        or (
          p.city_slug = coalesce(p_city_slug, v.city_slug)
          and exists (
            select 1 from public.launch_areas open_area
            where open_area.slug = p.city_slug and open_area.is_open
          )
        )
      )
      and (distance.km is null or distance.km <= v.radius_km)
      and (
        lower(coalesce(v.seeking, 'both')) not in ('women','woman','femme','femmes')
        or lower(coalesce(p.gender, '')) in ('women','woman','femme','femmes','female')
      )
      and (
        lower(coalesce(v.seeking, 'both')) not in ('men','man','homme','hommes')
        or lower(coalesce(p.gender, '')) in ('men','man','homme','hommes','male')
      )
      and (
        lower(coalesce(p.seeking, 'both')) not in ('women','woman','femme','femmes')
        or lower(coalesce(v.gender, '')) in ('women','woman','femme','femmes','female')
      )
      and (
        lower(coalesce(p.seeking, 'both')) not in ('men','man','homme','hommes')
        or lower(coalesce(v.gender, '')) in ('men','man','homme','hommes','male')
      )
      and not exists (
        select 1 from public.swipes sw
        where sw.actor_id = actor and sw.target_id = p.id
      )
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id = actor and b.blocked_id = p.id)
          or (b.blocker_id = p.id and b.blocked_id = actor)
      )
      and (p_cursor is null or p.updated_at < p_cursor)
  )
  select r.profile_id, r.first_name, r.age, r.city, r.city_slug, r.bio, r.avatar_path,
    r.gender, r.seeking, r.score, r.score_reason, r.status_type, r.venue,
    r.status_expires_at, r.cursor_updated_at, r.distance_band
  from ranked r
  where (p_min_age is null or r.age >= greatest(18, p_min_age))
    and (p_max_age is null or r.age <= p_max_age)
    -- The distance filter only applies when the viewer shared a position; people who did not
    -- share theirs cannot be placed, so they are left out when it is active.
    and (p_max_distance_km is null
         or not r.viewer_has_location
         or (r.km is not null and r.km <= p_max_distance_km))
  order by r.score desc, r.cursor_updated_at desc, r.profile_id
  limit greatest(1, least(coalesce(p_limit, 20), 50));
end;
$$;
revoke all on function public.get_discover_candidates(text, integer, timestamptz, integer, integer, numeric)
  from public, anon;
grant execute on function public.get_discover_candidates(text, integer, timestamptz, integer, integer, numeric)
  to authenticated;

-- ---------------------------------------------------------------------------------------
-- B. Like quota
-- ---------------------------------------------------------------------------------------
-- The limit (25 likes per rolling 24 h) is enforced by record_swipe; keep both in sync.
create or replace function public.get_like_quota()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  actor uuid := auth.uid();
  premium_active boolean;
  used integer;
  oldest timestamptz;
begin
  if actor is null then raise exception 'auth required' using errcode = '42501'; end if;
  select exists (select 1 from public.purchases p
    where p.user_id = actor and p.status = 'active'
      and p.product_id ilike '%premium%'
      and (p.expires_at is null or p.expires_at > now())) into premium_active;
  select count(*)::integer, min(s.created_at) into used, oldest from public.swipes s
    where s.actor_id = actor and s.direction = 'like'
      and s.created_at > now() - interval '24 hours';
  if premium_active then
    return jsonb_build_object('premium', true, 'limit', null, 'used', used,
                              'remaining', null, 'resetsAt', null);
  end if;
  return jsonb_build_object(
    'premium', false,
    'limit', 25,
    'used', used,
    'remaining', greatest(0, 25 - used),
    -- A slot frees up when the oldest like of the window turns 24 h old.
    'resetsAt', case when used >= 25 then oldest + interval '24 hours' else null end
  );
end;
$$;
revoke all on function public.get_like_quota() from public, anon;
grant execute on function public.get_like_quota() to authenticated;

-- ---------------------------------------------------------------------------------------
-- C. Private locations are coarse
-- ---------------------------------------------------------------------------------------
-- Two decimals is about 1.1 km in latitude. Distances stay useful for "near me" filters but a
-- stored position can no longer identify a street or a home.
create or replace function public.round_private_location()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.latitude := round(new.latitude, 2);
  new.longitude := round(new.longitude, 2);
  new.accuracy_m := greatest(coalesce(new.accuracy_m, 0), 1000);
  return new;
end;
$$;
drop trigger if exists user_location_private_round on public.user_location_private;
create trigger user_location_private_round
  before insert or update on public.user_location_private
  for each row execute function public.round_private_location();

-- Round what is already stored (the trigger does the work).
update public.user_location_private set updated_at = updated_at;
