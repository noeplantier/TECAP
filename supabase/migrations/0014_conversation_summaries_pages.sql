-- TÉCAP 0014 — conversation list in one query, paginated messages.
--
-- Written locally and NOT applied to any remote project. Apply after 0013 (see
-- supabase/verify.md).
--
--   A. get_conversation_summaries(): one row per conversation with the partner's card, the last
--      message preview and the unread count, newest activity first. Replaces downloading every
--      message of every match to find the last one.
--   B. get_conversation_messages(): one page of a conversation, newest first, with a stable
--      (created_at, id) cursor so messages that share a timestamp are neither skipped nor
--      repeated. It runs with the caller's rights, so row-level security (membership and
--      blocks) decides what is returned.

-- ---------------------------------------------------------------------------------------
-- A. Conversation list
-- ---------------------------------------------------------------------------------------
create or replace function public.get_conversation_summaries()
returns table (
  match_id uuid,
  matched_at timestamptz,
  profile_id uuid,
  first_name text,
  age integer,
  city text,
  bio text,
  avatar_path text,
  gender text,
  seeking text,
  last_message_id uuid,
  last_message_body text,
  last_message_at timestamptz,
  last_message_sender_id uuid,
  last_message_read_at timestamptz,
  unread_count integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    m.id,
    m.created_at,
    p.id,
    p.first_name,
    extract(year from age(current_date, p.birth_date))::integer,
    p.city,
    p.bio,
    p.avatar_path,
    p.gender,
    p.seeking,
    lm.id,
    left(lm.body, 140),
    lm.created_at,
    lm.sender_id,
    lm.read_at,
    coalesce(uc.n, 0)
  from public.matches m
  join public.profiles p
    on p.id = case when m.user_a = auth.uid() then m.user_b else m.user_a end
  left join lateral (
    select msg.id, msg.body, msg.created_at, msg.sender_id, msg.read_at
    from public.messages msg
    where msg.match_id = m.id
    order by msg.created_at desc, msg.id desc
    limit 1
  ) lm on true
  left join lateral (
    select count(*)::integer as n
    from public.messages msg
    where msg.match_id = m.id and msg.sender_id <> auth.uid() and msg.read_at is null
  ) uc on true
  where auth.uid() is not null
    and (m.user_a = auth.uid() or m.user_b = auth.uid())
    and not public.is_blocked_pair(m.user_a, m.user_b)
  order by coalesce(lm.created_at, m.created_at) desc, m.id;
$$;
revoke all on function public.get_conversation_summaries() from public, anon;
grant execute on function public.get_conversation_summaries() to authenticated;

-- ---------------------------------------------------------------------------------------
-- B. Paginated messages
-- ---------------------------------------------------------------------------------------
-- Pass the created_at and id of the OLDEST message already loaded to get the next older page.
create or replace function public.get_conversation_messages(
  p_match_id uuid,
  p_before_at timestamptz default null,
  p_before_id uuid default null,
  p_limit integer default 30
)
returns table (
  id uuid,
  match_id uuid,
  sender_id uuid,
  body text,
  created_at timestamptz,
  read_at timestamptz,
  client_message_id uuid
)
language sql
stable
security invoker
set search_path = public
as $$
  select msg.id, msg.match_id, msg.sender_id, msg.body, msg.created_at, msg.read_at,
         msg.client_message_id
  from public.messages msg
  where msg.match_id = p_match_id
    and (
      p_before_at is null
      or (msg.created_at, msg.id)
         < (p_before_at, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
    )
  order by msg.created_at desc, msg.id desc
  limit greatest(1, least(coalesce(p_limit, 30), 100));
$$;
revoke all on function public.get_conversation_messages(uuid, timestamptz, uuid, integer)
  from public, anon;
grant execute on function public.get_conversation_messages(uuid, timestamptz, uuid, integer)
  to authenticated;
