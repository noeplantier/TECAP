-- TÉCAP 0018 — richer profiles: a caption per photo, a few optional info fields, and the places
-- the person really went to.
--
-- Written locally and NOT applied to any remote project. Apply after 0017 (see verify.md).
--
--   * Everything is optional and chosen by the person. A person writes only their own row
--     (existing row-level security); the server checks the values.
--   * Others see these fields only under the same rule as the photos
--     (can_view_profile_media: discoverable, same city, not blocked).
--   * Visited places are private, and come from accepted pass scans only. A pass row can be
--     created by its owner, a scan record cannot: only validate_pass() writes it.

alter table public.profile_photos
  add column if not exists caption text not null default '' check (char_length(caption) <= 200);

alter table public.profiles
  add column if not exists occupation text not null default ''
    check (char_length(occupation) <= 60),
  add column if not exists favorite_outing text
    check (favorite_outing is null or favorite_outing in
      ('Verre / bar', 'Restaurant', 'Concert', 'Club', 'Match', 'Plage', 'Chill', 'Entre amis')),
  add column if not exists interests text[] not null default '{}'
    check (cardinality(interests) <= 6 and interests <@ array[
      'Musique', 'Concerts', 'Cocktails', 'Cuisine', 'Sport', 'Surf', 'Randonnée', 'Cinéma',
      'Art', 'Danse', 'Jeux', 'Voyages', 'Lecture', 'Photo']::text[]),
  add column if not exists favorite_places text[] not null default '{}'
    check (cardinality(favorite_places) <= 5
           and char_length(array_to_string(favorite_places, '')) <= 400);

grant insert (occupation, favorite_outing, interests, favorite_places)
  on public.profiles to authenticated;
grant update (occupation, favorite_outing, interests, favorite_places)
  on public.profiles to authenticated;

-- At most six photos per person, whatever the client does.
create or replace function public.limit_profile_photos()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.profile_photos where user_id = new.user_id) >= 6 then
    raise exception 'photo limit reached' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function public.limit_profile_photos() from public, anon, authenticated;
drop trigger if exists profile_photos_limit on public.profile_photos;
create trigger profile_photos_limit before insert on public.profile_photos
  for each row execute function public.limit_profile_photos();

create or replace function public.get_public_profile_details(p_profile uuid)
returns table (occupation text, favorite_outing text, interests text[], favorite_places text[])
language sql stable security definer set search_path = public as $$
  select p.occupation, p.favorite_outing, p.interests, p.favorite_places
  from public.profiles p
  where p.id = p_profile and public.can_view_profile_media(p_profile::text);
$$;
revoke all on function public.get_public_profile_details(uuid) from public, anon;
grant execute on function public.get_public_profile_details(uuid) to authenticated;

create or replace function public.get_my_visited_places()
returns table (venue text, event_name text, visited_at timestamptz)
language sql stable security definer set search_path = public as $$
  select e.venue, e.name, s.created_at
  from public.pass_scans s
  join public.passes p on p.id = s.pass_id
  join public.events e on e.id = p.event_id
  where auth.uid() is not null and p.user_id = auth.uid() and s.outcome = 'accepted'
  order by s.created_at desc
  limit 30;
$$;
revoke all on function public.get_my_visited_places() from public, anon;
grant execute on function public.get_my_visited_places() to authenticated;
