-- TÉCAP 0015 — list of the people the signed-in person blocked, so a block can be undone.
--
-- Written locally and NOT applied to any remote project. Apply after 0014 (see verify.md).
-- Only the blocker can see their own list; the blocked person sees nothing. Only a first name
-- and the date are returned, never a photo, city or any private field.

create or replace function public.get_blocked_profiles()
returns table (profile_id uuid, first_name text, blocked_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.first_name, b.created_at
  from public.blocks b
  join public.profiles p on p.id = b.blocked_id
  where auth.uid() is not null and b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;
revoke all on function public.get_blocked_profiles() from public, anon;
grant execute on function public.get_blocked_profiles() to authenticated;
