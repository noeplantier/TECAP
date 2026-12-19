-- Row-level-security and RPC behaviour tests. Runs on the LOCAL scratch database built by
-- run.sh (stand-in auth/storage schemas), inside one transaction that is rolled back.
-- Each check is recorded in tests.results; the script fails at the end if any check failed.

begin;

create schema tests;
create table tests.results (n serial primary key, name text not null, ok boolean not null, detail text);
create table tests.ctx (key text primary key, val uuid not null);
grant usage on schema tests to public;
grant all on tests.results, tests.ctx to public;
grant usage on sequence tests.results_n_seq to public;

create function tests.check(p_name text, p_ok boolean, p_detail text default null)
returns void language sql as $$
  insert into tests.results (name, ok, detail) values (p_name, coalesce(p_ok, false), p_detail)
$$;
create function tests.u(p int) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(p::text, 12, '0'))::uuid
$$;
create function tests.id(p_key text) returns uuid language sql stable as $$
  select val from tests.ctx where key = p_key
$$;
-- SQLSTATE of the statement, or null when it succeeded.
create function tests.err(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return null; exception when others then return sqlstate; end $$;
-- Number of rows the query returns under the current role.
create function tests.n(p_sql text) returns bigint language plpgsql as $$
declare v bigint; begin execute 'select count(*) from (' || p_sql || ') q' into v; return v; end $$;
create function tests.logout() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', '', true);
end $$;
create function tests.login(p_user uuid) returns void language plpgsql as $$
begin
  perform tests.logout();
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
end $$;
create function tests.anon() returns void language plpgsql as $$
begin
  perform tests.logout();
  perform set_config('request.jwt.claim.role', 'anon', true);
  set local role anon;
end $$;
create function tests.service() returns void language plpgsql as $$
begin
  perform tests.logout();
  perform set_config('request.jwt.claim.role', 'service_role', true);
  set local role service_role;
end $$;

-- ---------------------------------------------------------------------------------------
-- Seed (as the superuser, like the service role)
--   1 Alice, 2 Bob, 3 Carol (Saint-Brieuc)  4 Dave (Guingamp)  5 Eve, 6 Finn (matched, block test)
--   7, 8 signed-up people without a profile  21/22 mutual-like pair  23/24 invitation pair
--   30 liker  31 premium liker  40/41 account deletion pair  101..130 swipe targets
-- ---------------------------------------------------------------------------------------
insert into auth.users (id, email)
select tests.u(n), 'user' || n || '@example.test'
from unnest(array[1,2,3,4,5,6,7,8,21,22,23,24,30,31,40,41]) n
union all select tests.u(100 + n), 'target' || n || '@example.test' from generate_series(1, 30) n;

insert into public.profiles (id, first_name, birth_date, city, city_slug, bio, discover_visible,
                             is_18_plus_verified)
select tests.u(n), 'P' || n, date '1995-05-05',
       case when n = 4 then 'Guingamp' else 'Saint-Brieuc' end,
       case when n = 4 then 'guingamp' else 'saint-brieuc' end,
       'bio', true, true
from unnest(array[1,2,3,4,5,6,21,22,23,24,30,31,40,41]) n
union all
select tests.u(100 + n), 'T' || n, date '1995-05-05', 'Saint-Brieuc', 'saint-brieuc', 'bio', true, true
from generate_series(1, 30) n;

insert into public.matches (user_a, user_b)
select least(a, b), greatest(a, b)
from (values (tests.u(1), tests.u(2)), (tests.u(5), tests.u(6)),
             (tests.u(23), tests.u(24)), (tests.u(40), tests.u(41))) v(a, b);
insert into tests.ctx
select k, m.id from (values ('match_ab', tests.u(1), tests.u(2)), ('match_ef', tests.u(5), tests.u(6)),
                            ('match_k', tests.u(23), tests.u(24)), ('match_zy', tests.u(40), tests.u(41))) v(k, a, b)
join public.matches m on m.user_a = least(v.a, v.b) and m.user_b = greatest(v.a, v.b);

insert into public.messages (match_id, sender_id, body)
values (tests.id('match_ab'), tests.u(1), 'salut Bob'),
       (tests.id('match_ef'), tests.u(5), 'salut Finn'),
       (tests.id('match_zy'), tests.u(41), 'salut Zoe');
insert into public.user_location_private (user_id, latitude, longitude, consented_at)
values (tests.u(1), 48.51420, -2.76580, now());
insert into public.purchases (user_id, product_id, purchase_type, status)
values (tests.u(31), 'premium-1', 'subscription', 'active');
-- A pending invitation from Eve to Finn, to check that a block expires it.
insert into public.catch_tonight_requests (match_id, sender_id, receiver_id, intent)
values (tests.id('match_ef'), tests.u(5), tests.u(6), 'verre');

-- ---------------------------------------------------------------------------------------
-- Structure
-- ---------------------------------------------------------------------------------------
select tests.check('structure: every public table has row-level security',
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity) = 0,
  (select string_agg(c.relname, ', ') from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity));
select tests.check('structure: every SECURITY DEFINER function pins its search_path',
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) = 0,
  (select string_agg(p.proname, ', ') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')));
select tests.check('structure: anonymous users can run no SECURITY DEFINER function except the waitlist',
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef
     and p.proname not in ('get_rennes_waitlist_status', 'join_rennes_waitlist',
                           'get_zone_waitlist_status', 'join_zone_waitlist',
                           'record_qr_scan', 'register_preregistration', 'confirm_preregistration')
     and has_function_privilege('anon', p.oid, 'execute')) = 0,
  (select string_agg(p.proname, ', ') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef
     and p.proname not in ('get_rennes_waitlist_status', 'join_rennes_waitlist',
                           'get_zone_waitlist_status', 'join_zone_waitlist',
                           'record_qr_scan', 'register_preregistration', 'confirm_preregistration')
     and has_function_privilege('anon', p.oid, 'execute')));
select tests.check('structure: signed-in clients have no direct write on server-owned tables',
  not has_table_privilege('authenticated', 'public.messages', 'insert')
  and not has_table_privilege('authenticated', 'public.swipes', 'insert')
  and not has_table_privilege('authenticated', 'public.blocks', 'insert')
  and not has_table_privilege('authenticated', 'public.reports', 'insert')
  and not has_table_privilege('authenticated', 'public.catch_tonight_requests', 'insert')
  and not has_table_privilege('authenticated', 'public.catch_tonight_requests', 'update')
  and not has_table_privilege('authenticated', 'public.likes_usage', 'update'));
select tests.check('photos: both buckets are private',
  (select count(*) from storage.buckets where id in ('profile-photos', 'tecap-profile-photos') and public) = 0
  and (select count(*) from storage.buckets where id in ('profile-photos', 'tecap-profile-photos')) = 2);

-- ---------------------------------------------------------------------------------------
-- Isolation: own data only
-- ---------------------------------------------------------------------------------------
select tests.login(tests.u(1));
select tests.check('profiles: a member reads only their own row', tests.n('select 1 from public.profiles') = 1);
select tests.check('matches: a member sees only their own matches', tests.n('select 1 from public.matches') = 1);
select tests.check('private location: the owner reads their own position',
  tests.n('select 1 from public.user_location_private') = 1);
select tests.check('messages: direct insert is refused (RPC only)',
  tests.err(format('insert into public.messages (match_id, sender_id, body) values (%L, %L, %L)',
                   tests.id('match_ab'), tests.u(1), 'x')) = '42501');
select tests.check('swipes: direct insert is refused, so the quota cannot be bypassed',
  tests.err(format('insert into public.swipes (actor_id, target_id, direction) values (%L, %L, %L)',
                   tests.u(1), tests.u(3), 'like')) = '42501');
select tests.check('purchases: a client cannot grant itself an entitlement',
  tests.err(format('insert into public.purchases (user_id, product_id, purchase_type) values (%L, %L, %L)',
                   tests.u(1), 'premium-1', 'subscription')) = '42501');
select tests.check('quota table: a client cannot reset its counter',
  tests.err(format('insert into public.likes_usage (user_id, likes_used) values (%L, 0)', tests.u(1))) = '42501');

select tests.login(tests.u(2));
select tests.check('messages: the other member reads the conversation',
  tests.n(format('select 1 from public.messages where match_id = %L', tests.id('match_ab'))) = 1);
select tests.check('private location: another member cannot read it',
  tests.n('select 1 from public.user_location_private') = 0);
select tests.check('notifications: a member cannot read someone else''s',
  tests.n(format('select 1 from public.notifications where user_id = %L', tests.u(1))) = 0);

select tests.login(tests.u(3));
select tests.check('matches: someone outside the match sees nothing', tests.n('select 1 from public.matches') = 0);
select tests.check('messages: someone outside the match reads nothing', tests.n('select 1 from public.messages') = 0);
select tests.check('chat: a non-member cannot send into a conversation',
  tests.err(format('select public.send_chat_message(%L, %L, gen_random_uuid())', tests.id('match_ab'), 'hello')) = '42501');
select tests.check('chat: a non-member cannot mark a conversation read',
  tests.err(format('select public.mark_conversation_read(%L)', tests.id('match_ab'))) = '42501');
select tests.check('match profiles: a non-member gets no rows',
  tests.n(format('select 1 from public.get_match_profiles(array[%L]::uuid[])', tests.id('match_ab'))) = 0);

-- ---------------------------------------------------------------------------------------
-- Discovery never leaks private fields and respects visibility
-- ---------------------------------------------------------------------------------------
select tests.login(tests.u(1));
select tests.check('discovery: returns people of the zone, never the viewer, never a closed zone',
  (select array_agg(profile_id) from public.get_discover_candidates(null, 50)) @> array[tests.u(3)]
  and not ((select array_agg(profile_id) from public.get_discover_candidates(null, 50)) && array[tests.u(1), tests.u(4)]));
select tests.check('discovery: no birth date, coordinates or email in the result',
  not exists (
    select 1 from public.get_discover_candidates(null, 5) c,
         lateral jsonb_object_keys(to_jsonb(c)) k
    where k in ('birth_date', 'latitude', 'longitude', 'email', 'lat', 'lng', 'km',
                'viewer_has_location')));
select tests.check('match profiles: the partner is returned without a birth date',
  tests.n(format('select 1 from public.get_match_profiles(array[%L]::uuid[])', tests.id('match_ab'))) = 1
  and not exists (
    select 1 from public.get_match_profiles(array[tests.id('match_ab')]) c,
         lateral jsonb_object_keys(to_jsonb(c)) k where k = 'birth_date'));

-- ---------------------------------------------------------------------------------------
-- Chat: idempotency and unread
-- ---------------------------------------------------------------------------------------
select tests.login(tests.u(1));
select public.send_chat_message(tests.id('match_ab'), 'idempotent', tests.u(9001));
select public.send_chat_message(tests.id('match_ab'), 'idempotent', tests.u(9001));
select tests.check('chat: retrying with the same client id stores one message',
  tests.n(format('select 1 from public.messages where client_message_id = %L', tests.u(9001))) = 1);
select tests.check('chat: reusing a client id with other content is refused',
  tests.err(format('select public.send_chat_message(%L, %L, %L)', tests.id('match_ab'), 'other', tests.u(9001))) = '22023');
select tests.login(tests.u(2));
select tests.check('chat: unread counter counts the other person''s messages',
  public.get_unread_message_count() = 2);
select public.mark_conversation_read(tests.id('match_ab'));
select tests.check('chat: opening the conversation clears the counter', public.get_unread_message_count() = 0);

-- ---------------------------------------------------------------------------------------
-- Matching and quota
-- ---------------------------------------------------------------------------------------
select tests.login(tests.u(21));
select tests.check('swipe: a one-sided like does not match',
  (public.record_swipe(tests.u(22), 'like') ->> 'matched')::boolean = false);
select tests.login(tests.u(22));
select tests.check('swipe: a mutual like creates a match with its id',
  (public.record_swipe(tests.u(21), 'like') ->> 'matched')::boolean
  and (public.record_swipe(tests.u(21), 'like') ->> 'reason') = 'already_recorded');
select tests.logout();
select tests.check('swipe: a mutual like creates exactly one match',
  (select count(*) from public.matches where user_a = least(tests.u(21), tests.u(22))
                                         and user_b = greatest(tests.u(21), tests.u(22))) = 1);

select tests.login(tests.u(30));
do $$
declare r jsonb; i int; allowed_count int := 0;
begin
  for i in 1..25 loop
    r := public.record_swipe(tests.u(100 + i), 'like');
    if (r ->> 'allowed')::boolean then allowed_count := allowed_count + 1; end if;
  end loop;
  perform tests.check('quota: 25 likes are allowed in 24 hours', allowed_count = 25);
  r := public.record_swipe(tests.u(126), 'like');
  perform tests.check('quota: the 26th like is refused with daily_limit',
    (r ->> 'allowed')::boolean = false and r ->> 'reason' = 'daily_limit', r::text);
  r := public.record_swipe(tests.u(127), 'pass');
  perform tests.check('quota: a dislike stays free after the limit', (r ->> 'allowed')::boolean, r::text);
end $$;
select tests.login(tests.u(31));
do $$
declare r jsonb; i int; allowed_count int := 0;
begin
  for i in 1..26 loop
    r := public.record_swipe(tests.u(100 + i), 'like');
    if (r ->> 'allowed')::boolean then allowed_count := allowed_count + 1; end if;
  end loop;
  perform tests.check('quota: a premium account is not limited to 25', allowed_count = 26);
end $$;
select tests.check('quota: a premium account is reported as unlimited',
  (public.get_like_quota() ->> 'premium')::boolean and public.get_like_quota() -> 'remaining' = 'null'::jsonb);
select tests.login(tests.u(30));
select tests.check('quota: the counter shows 25 used, none left, and when a slot frees up',
  (public.get_like_quota() ->> 'used')::int = 25
  and (public.get_like_quota() ->> 'remaining')::int = 0
  and (public.get_like_quota() ->> 'resetsAt') is not null
  and (public.get_like_quota() ->> 'premium')::boolean = false);
select tests.login(tests.u(3));
select tests.check('quota: a fresh account has all 25 likes',
  (public.get_like_quota() ->> 'remaining')::int = 25 and (public.get_like_quota() ->> 'resetsAt') is null);
select tests.anon();
select tests.check('quota: anonymous users cannot read it',
  tests.err('select public.get_like_quota()') = '42501');

-- ---------------------------------------------------------------------------------------
-- Blocking (Eve blocks Finn, who are matched and have an unread message and a pending invitation)
-- ---------------------------------------------------------------------------------------
select tests.login(tests.u(6));
select tests.check('block: before blocking, the recipient has an unread message', public.get_unread_message_count() = 1);
select tests.check('block: before blocking, the conversation is readable',
  tests.n(format('select 1 from public.messages where match_id = %L', tests.id('match_ef'))) = 1);
select tests.login(tests.u(5));
select tests.check('block: a client cannot write the blocks table directly',
  tests.err(format('insert into public.blocks (blocker_id, blocked_id) values (%L, %L)', tests.u(5), tests.u(3))) = '42501');
select tests.check('block: cannot block yourself', tests.err(format('select public.block_profile(%L)', tests.u(5))) = '22023');
select public.block_profile(tests.u(6));
select tests.check('block: the blocker sees their own block', tests.n('select 1 from public.blocks') = 1);
select tests.check('block: the blocker no longer gets the match profile',
  tests.n(format('select 1 from public.get_match_profiles(array[%L]::uuid[])', tests.id('match_ef'))) = 0);
select tests.check('block: the blocker no longer reads the conversation',
  tests.n(format('select 1 from public.messages where match_id = %L', tests.id('match_ef'))) = 0);
select tests.check('block: the match disappears from the blocker''s list',
  tests.n(format('select 1 from public.matches where id = %L', tests.id('match_ef'))) = 0);
select tests.check('block: the blocked person is hidden from discovery',
  not coalesce((select array_agg(profile_id) from public.get_discover_candidates(null, 50)) @> array[tests.u(6)], false));
select tests.check('block: swiping the blocked person is refused',
  (public.record_swipe(tests.u(6), 'like') ->> 'reason') = 'blocked');
select tests.check('block: the blocker cannot send a message anymore',
  tests.err(format('select public.send_chat_message(%L, %L, gen_random_uuid())', tests.id('match_ef'), 'hi')) = '42501');
select tests.login(tests.u(6));
select tests.check('block: the blocked person cannot see who blocked them', tests.n('select 1 from public.blocks') = 0);
select tests.check('block: the blocked person no longer reads the conversation',
  tests.n(format('select 1 from public.messages where match_id = %L', tests.id('match_ef'))) = 0);
select tests.check('block: the blocked person''s unread counter ignores the blocker', public.get_unread_message_count() = 0);
select tests.check('block: the blocked person cannot send either',
  tests.err(format('select public.send_chat_message(%L, %L, gen_random_uuid())', tests.id('match_ef'), 'hi')) = '42501');
select tests.check('block: the blocked person no longer sees the blocker in discovery',
  not coalesce((select array_agg(profile_id) from public.get_discover_candidates(null, 50)) @> array[tests.u(5)], false));
select tests.logout();
select tests.check('block: a pending invitation between them is expired',
  (select status from public.catch_tonight_requests where sender_id = tests.u(5) and receiver_id = tests.u(6)) = 'expired');

-- Status and photo visibility under a block
select tests.login(tests.u(5));
insert into public.evening_statuses (user_id, city, status_type, venue, expires_at)
values (tests.u(5), 'Saint-Brieuc', 'bar', 'Le Chai', now() + interval '2 hours');
insert into storage.objects (bucket_id, name, owner)
values ('profile-photos', tests.u(5)::text || '/avatar.jpg', tests.u(5));
select tests.login(tests.u(6));
select tests.check('block: a blocked person cannot see the blocker''s status',
  tests.n(format('select 1 from public.evening_statuses where user_id = %L', tests.u(5))) = 0);
select tests.check('block: a blocked person cannot see the blocker''s photos',
  tests.n(format('select 1 from storage.objects where bucket_id = %L and name like %L', 'profile-photos', tests.u(5)::text || '/%')) = 0);
select tests.login(tests.u(5));
select public.unblock_profile(tests.u(6));
select tests.check('block: unblocking restores the conversation',
  tests.n(format('select 1 from public.get_match_profiles(array[%L]::uuid[])', tests.id('match_ef'))) = 1);
select tests.login(tests.u(6));
select tests.check('block: after unblocking the status is visible again',
  tests.n(format('select 1 from public.evening_statuses where user_id = %L', tests.u(5))) = 1);

-- ---------------------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------------------
select tests.login(tests.u(1));
select tests.check('report: a valid report is stored and returns its id',
  public.report_profile(tests.u(3), 'harassment', 'détails') is not null);
select tests.check('report: an unknown reason is refused',
  tests.err(format('select public.report_profile(%L, %L)', tests.u(3), 'because')) = '22023');
select tests.check('report: cannot report yourself',
  tests.err(format('select public.report_profile(%L, %L)', tests.u(1), 'spam')) = '22023');
select tests.check('report: a client cannot insert reports directly',
  tests.err(format('insert into public.reports (reporter_id, reported_user_id, reason) values (%L, %L, %L)', tests.u(1), tests.u(3), 'spam')) = '42501');
select tests.check('report: the reporter can read their own report', tests.n('select 1 from public.reports') = 1);
select tests.login(tests.u(3));
select tests.check('report: the reported person cannot read it', tests.n('select 1 from public.reports') = 0);

-- ---------------------------------------------------------------------------------------
-- Invitations "On se capte ce soir ?"
-- ---------------------------------------------------------------------------------------
select tests.login(tests.u(1));
select public.send_catch_request(tests.id('match_ab'), 'verre', 'Le Chai', 'ce soir', 'On y va ?', tests.u(7001));
select tests.check('invitation: send stores one pending invitation addressed to the other member',
  (select count(*) from public.catch_tonight_requests where sender_id = tests.u(1) and receiver_id = tests.u(2) and status = 'pending') = 1);
select tests.check('invitation: the same key returns the same invitation, not a second one',
  (public.send_catch_request(tests.id('match_ab'), 'verre', 'Le Chai', 'ce soir', 'On y va ?', tests.u(7001))).id
    = (select id from public.catch_tonight_requests where client_request_id = tests.u(7001)));
select tests.check('invitation: a second pending invitation for the same match is refused',
  tests.err(format('select public.send_catch_request(%L, %L, null, null, null, gen_random_uuid())', tests.id('match_ab'), 'manger')) = '23505');
select tests.check('invitation: the sender cannot answer their own invitation',
  tests.err(format('select public.respond_to_catch_request(%L, %L)',
    (select id from public.catch_tonight_requests where client_request_id = tests.u(7001)), 'accepted')) = '42501');
select tests.check('invitation: a client cannot insert or update invitations directly',
  tests.err(format('update public.catch_tonight_requests set status = %L', 'accepted')) = '42501');
select tests.login(tests.u(3));
select tests.check('invitation: a non-member cannot send into the match',
  tests.err(format('select public.send_catch_request(%L, %L)', tests.id('match_ab'), 'verre')) = '42501');
select tests.check('invitation: a non-member sees no invitation', tests.n('select 1 from public.list_catch_requests()') = 0);
select tests.login(tests.u(2));
select tests.check('invitation: the receiver is notified',
  tests.n(format('select 1 from public.notifications where user_id = %L and type = %L', tests.u(2), 'catch')) >= 1);
select tests.check('invitation: the receiver accepts',
  (public.respond_to_catch_request((select id from public.catch_tonight_requests where client_request_id = tests.u(7001)), 'accepted')).status = 'accepted');
select tests.check('invitation: answering the same way again is a safe retry',
  (public.respond_to_catch_request((select id from public.catch_tonight_requests where client_request_id = tests.u(7001)), 'accepted')).status = 'accepted');
select tests.check('invitation: an answered invitation cannot be changed',
  tests.err(format('select public.respond_to_catch_request(%L, %L)',
    (select id from public.catch_tonight_requests where client_request_id = tests.u(7001)), 'declined')) = '22023');
select tests.login(tests.u(1));
select tests.check('invitation: the sender sees the answer',
  (select status from public.list_catch_requests(tests.id('match_ab')) limit 1) = 'accepted');
select tests.check('invitation: the sender is notified of the answer',
  tests.n(format('select 1 from public.notifications where user_id = %L and type = %L', tests.u(1), 'catch')) >= 1);

-- Alternative proposal, expiry, auto-expiry on resend
select tests.login(tests.u(23));
select public.send_catch_request(tests.id('match_k'), 'concert', null, null, null, tests.u(7002));
select tests.login(tests.u(24));
select tests.check('invitation: proposing something else needs a message',
  tests.err(format('select public.respond_to_catch_request(%L, %L)',
    (select id from public.catch_tonight_requests where client_request_id = tests.u(7002)), 'alternative')) = '22023');
select tests.check('invitation: propose something else with a message',
  (public.respond_to_catch_request((select id from public.catch_tonight_requests where client_request_id = tests.u(7002)), 'alternative', 'Plutôt un verre ?')).alternative_message_optional = 'Plutôt un verre ?');
select tests.login(tests.u(23));
select tests.check('invitation: the sender sees the alternative',
  (select status from public.list_catch_requests(tests.id('match_k')) limit 1) = 'alternative');
select public.send_catch_request(tests.id('match_k'), 'club', null, null, null, tests.u(7003));
select tests.logout();
update public.catch_tonight_requests set expires_at = now() - interval '1 hour' where client_request_id = tests.u(7003);
select tests.login(tests.u(23));
select tests.check('invitation: an expired invitation is shown as expired before any cleanup',
  (select status from public.list_catch_requests(tests.id('match_k')) where id = (select id from public.catch_tonight_requests where client_request_id = tests.u(7003))) = 'expired');
select tests.login(tests.u(24));
select tests.check('invitation: answering an expired invitation does not accept it',
  (public.respond_to_catch_request((select id from public.catch_tonight_requests where client_request_id = tests.u(7003)), 'accepted')).status = 'expired');
select tests.login(tests.u(23));
select public.send_catch_request(tests.id('match_k'), 'verre', null, null, null, tests.u(7004));
select tests.logout();
update public.catch_tonight_requests set expires_at = now() - interval '1 hour' where client_request_id = tests.u(7004);
select tests.login(tests.u(23));
select tests.check('invitation: a stale pending invitation does not block a new one',
  tests.err(format('select public.send_catch_request(%L, %L, null, null, null, %L)', tests.id('match_k'), 'verre', tests.u(7005))) is null);
select tests.check('invitation: clients cannot run the expiry job',
  tests.err('select public.expire_catch_requests()') = '42501');
select tests.service();
select tests.check('invitation: the service role can run the expiry job',
  tests.err('select public.expire_catch_requests()') is null);

-- ---------------------------------------------------------------------------------------
-- Discovery filters and coarse locations
-- ---------------------------------------------------------------------------------------
select tests.logout();
update public.profiles set birth_date = (current_date - interval '19 years 6 months')::date where id = tests.u(101);
update public.profiles set birth_date = (current_date - interval '40 years 1 month')::date where id = tests.u(102);
insert into public.user_location_private (user_id, latitude, longitude, consented_at)
values (tests.u(101), 48.5200, -2.7700, now()),  -- about 1 km from Alice
       (tests.u(102), 48.5900, -2.7700, now());  -- about 9 km from Alice

select tests.check('location: stored positions are rounded to about 1 km, even when written by the service',
  (select latitude from public.user_location_private where user_id = tests.u(1)) = 48.51
  and (select longitude from public.user_location_private where user_id = tests.u(1)) = -2.77);
select tests.login(tests.u(1));
update public.user_location_private set latitude = 48.123456, longitude = -2.987654, accuracy_m = 5
 where user_id = tests.u(1);
select tests.logout();
select tests.check('location: a client cannot store a precise position or a precise accuracy',
  (select latitude from public.user_location_private where user_id = tests.u(1)) = 48.12
  and (select accuracy_m from public.user_location_private where user_id = tests.u(1)) >= 1000);
-- Put Alice back near Saint-Brieuc for the distance checks.
update public.user_location_private set latitude = 48.5142, longitude = -2.7658 where user_id = tests.u(1);

select tests.login(tests.u(1));
select tests.check('filters: the age range keeps only matching ages',
  (select array_agg(profile_id order by profile_id)
     from public.get_discover_candidates(null, 50, null, 18, 20, null)) = array[tests.u(101)]
  and (select array_agg(profile_id order by profile_id)
     from public.get_discover_candidates(null, 50, null, 35, null, null)) = array[tests.u(102)]);
select tests.check('filters: nobody under 18 can be requested',
  (select count(*) from public.get_discover_candidates(null, 50, null, 5, 17, null)) = 0);
select tests.check('filters: the distance filter keeps people within range and drops the rest',
  (select array_agg(profile_id order by profile_id)
     from public.get_discover_candidates(null, 50, null, null, null, 5)) = array[tests.u(101)]
  and (select array_agg(profile_id) from public.get_discover_candidates(null, 50, null, null, null, 12))
        @> array[tests.u(101), tests.u(102)]
  and not coalesce((select array_agg(profile_id)
        from public.get_discover_candidates(null, 50, null, null, null, 12)) @> array[tests.u(103)], false));
select tests.check('filters: only a coarse distance band is returned, never coordinates',
  (select distance_band from public.get_discover_candidates(null, 50) where profile_id = tests.u(101)) = 'moins de 5 km'
  and (select distance_band from public.get_discover_candidates(null, 50) where profile_id = tests.u(102)) = 'moins de 10 km'
  and (select distance_band from public.get_discover_candidates(null, 50) where profile_id = tests.u(103)) is null);
select tests.login(tests.u(3));
select tests.check('filters: without a shared position the distance filter is ignored and no band is returned',
  (select count(*) from public.get_discover_candidates(null, 50, null, null, null, 5)) > 5
  and (select count(*) from public.get_discover_candidates(null, 50) where distance_band is not null) = 0);
select tests.anon();
select tests.check('filters: anonymous users cannot use discovery',
  tests.err('select * from public.get_discover_candidates(null, 5)') = '42501');

-- ---------------------------------------------------------------------------------------
-- Conversation list and paginated messages
-- ---------------------------------------------------------------------------------------
select tests.logout();
-- A second match for the invitation pair's first member, with an older conversation.
insert into public.matches (user_a, user_b)
values (least(tests.u(23), tests.u(21)), greatest(tests.u(23), tests.u(21)));
insert into tests.ctx select 'match_k21', id from public.matches
  where user_a = least(tests.u(23), tests.u(21)) and user_b = greatest(tests.u(23), tests.u(21));
-- Seven messages in match_k: two share the exact same timestamp (cursor edge case). The newest
-- one (msg 7) has a timestamp of its own so the checks do not depend on random id ordering.
insert into public.messages (match_id, sender_id, body, created_at, read_at)
select tests.id('match_k'), case when n % 2 = 0 then tests.u(23) else tests.u(24) end,
       'msg ' || n,
       case when n in (4, 5) then now() - interval '90 minutes' else now() - (interval '1 hour' * (8 - n)) end,
       case when n <= 3 then now() else null end
from generate_series(1, 7) n;
insert into public.messages (match_id, sender_id, body, created_at)
values (tests.id('match_k21'), tests.u(21), 'old hello', now() - interval '3 days');

select tests.login(tests.u(23));
select tests.check('conversations: one row per match, newest activity first',
  (select array_agg(match_id order by last_message_at desc) from public.get_conversation_summaries())
    = array[tests.id('match_k'), tests.id('match_k21')]
  and tests.n('select 1 from public.get_conversation_summaries()') = 2);
select tests.check('conversations: preview, last sender and unread count are right',
  (select last_message_body from public.get_conversation_summaries() where match_id = tests.id('match_k')) = 'msg 7'
  and (select unread_count from public.get_conversation_summaries() where match_id = tests.id('match_k'))
        = (select count(*) from public.messages where match_id = tests.id('match_k') and sender_id = tests.u(24) and read_at is null)
  and (select unread_count from public.get_conversation_summaries() where match_id = tests.id('match_k21')) = 1);
select tests.check('conversations: the list exposes no birth date or private field',
  not exists (select 1 from public.get_conversation_summaries() c, lateral jsonb_object_keys(to_jsonb(c)) k
              where k in ('birth_date', 'email', 'latitude', 'longitude')));

select tests.check('messages: pages are newest first, without gaps or repeats, even on equal timestamps',
  (with first as (select * from public.get_conversation_messages(tests.id('match_k'), null, null, 3)),
        oldest1 as (select created_at, id from first order by created_at asc, id asc limit 1),
        second as (select m.* from oldest1 o, public.get_conversation_messages(tests.id('match_k'), o.created_at, o.id, 3) m),
        oldest2 as (select created_at, id from second order by created_at asc, id asc limit 1),
        third as (select m.* from oldest2 o, public.get_conversation_messages(tests.id('match_k'), o.created_at, o.id, 3) m),
        everything as (select * from first union all select * from second union all select * from third)
   select (select count(*) from everything) = 7
      and (select count(distinct id) from everything) = 7
      and (select count(*) from first) = 3 and (select count(*) from second) = 3 and (select count(*) from third) = 1));
select tests.check('messages: the first page starts with the newest message',
  (select body from public.get_conversation_messages(tests.id('match_k'), null, null, 3) limit 1) = 'msg 7');
select tests.check('messages: the page size is at least one and never above 100',
  tests.n(format('select 1 from public.get_conversation_messages(%L, null, null, 0)', tests.id('match_k'))) = 1);
select tests.check('messages: a message carries its idempotency key for de-duplication',
  (select count(*) from public.get_conversation_messages(tests.id('match_k'), null, null, 30) where client_message_id is null) = 0);

select tests.login(tests.u(3));
select tests.check('messages: a non-member gets no page and no conversation row',
  tests.n(format('select 1 from public.get_conversation_messages(%L, null, null, 30)', tests.id('match_k'))) = 0
  and tests.n('select 1 from public.get_conversation_summaries()') = 0);

select tests.login(tests.u(23));
select public.block_profile(tests.u(21));
select tests.check('conversations: a blocked conversation leaves the list and its messages',
  tests.n('select 1 from public.get_conversation_summaries()') = 1
  and tests.n(format('select 1 from public.get_conversation_messages(%L, null, null, 30)', tests.id('match_k21'))) = 0);
select tests.login(tests.u(21));
select tests.check('conversations: the blocked person no longer sees it either',
  tests.n(format('select 1 from public.get_conversation_summaries() where match_id = %L', tests.id('match_k21'))) = 0
  and tests.n(format('select 1 from public.get_conversation_messages(%L, null, null, 30)', tests.id('match_k21'))) = 0);
select tests.login(tests.u(23));
select public.unblock_profile(tests.u(21));
select tests.anon();
select tests.check('conversations: anonymous users cannot call them',
  tests.err('select * from public.get_conversation_summaries()') = '42501'
  and tests.err(format('select * from public.get_conversation_messages(%L)', tests.id('match_k'))) = '42501');

-- ---------------------------------------------------------------------------------------
-- Blocked people list (so a block can be undone)
-- ---------------------------------------------------------------------------------------
select tests.login(tests.u(23));
select public.block_profile(tests.u(21));
select tests.check('blocked list: the blocker sees who they blocked, with a first name and a date only',
  (select count(*) from public.get_blocked_profiles()) = 1
  and (select first_name from public.get_blocked_profiles()) = 'P21'
  and not exists (select 1 from public.get_blocked_profiles() c, lateral jsonb_object_keys(to_jsonb(c)) k
                  where k in ('birth_date', 'city', 'avatar_path', 'bio', 'email')));
select tests.login(tests.u(21));
select tests.check('blocked list: the blocked person sees nothing about it',
  tests.n('select 1 from public.get_blocked_profiles()') = 0);
select tests.login(tests.u(3));
select tests.check('blocked list: someone else sees an empty list',
  tests.n('select 1 from public.get_blocked_profiles()') = 0);
select tests.login(tests.u(23));
select public.unblock_profile(tests.u(21));
select tests.check('blocked list: unblocking removes the person from the list',
  tests.n('select 1 from public.get_blocked_profiles()') = 0);
select tests.anon();
select tests.check('blocked list: anonymous users cannot call it',
  tests.err('select * from public.get_blocked_profiles()') = '42501');

-- ---------------------------------------------------------------------------------------
-- Evening statuses
-- ---------------------------------------------------------------------------------------
select tests.login(tests.u(1));
insert into public.evening_statuses (user_id, city, status_type, venue, expires_at)
values (tests.u(1), 'Saint-Brieuc', 'bar', 'Le Chai', now() + interval '2 hours');
select tests.check('status: a status cannot last more than 12 hours',
  tests.err(format('update public.evening_statuses set expires_at = now() + interval %L where user_id = %L', '24 hours', tests.u(1))) = '42501');
select tests.check('status: a status cannot be created in the past',
  tests.err(format('insert into public.evening_statuses (user_id, city, status_type, expires_at) values (%L, %L, %L, now() - interval %L)', tests.u(3), 'Saint-Brieuc', 'bar', '1 hour')) = '42501');
select tests.login(tests.u(3));
select tests.check('status: someone cannot publish a status for another person',
  tests.err(format('insert into public.evening_statuses (user_id, city, status_type, expires_at) values (%L, %L, %L, now() + interval %L)', tests.u(1), 'Saint-Brieuc', 'bar', '1 hour')) = '42501');
select tests.check('status: same-city people see a volunteered status',
  tests.n(format('select 1 from public.evening_statuses where user_id = %L', tests.u(1))) = 1);
select tests.login(tests.u(4));
select tests.check('status: people of another city do not see it',
  tests.n(format('select 1 from public.evening_statuses where user_id = %L', tests.u(1))) = 0);
select tests.login(tests.u(1));
update public.profiles set discover_visible = false where id = tests.u(1);
select tests.login(tests.u(3));
select tests.check('status: hiding the profile hides the status',
  tests.n(format('select 1 from public.evening_statuses where user_id = %L', tests.u(1))) = 0);
select tests.login(tests.u(1));
select tests.check('status: the owner still sees their own status',
  tests.n(format('select 1 from public.evening_statuses where user_id = %L', tests.u(1))) = 1);
delete from public.evening_statuses where user_id = tests.u(1);
select tests.check('status: the owner can delete it',
  tests.n(format('select 1 from public.evening_statuses where user_id = %L', tests.u(1))) = 0);

-- ---------------------------------------------------------------------------------------
-- Photos
-- ---------------------------------------------------------------------------------------
select tests.login(tests.u(1));
insert into storage.objects (bucket_id, name, owner)
values ('profile-photos', tests.u(1)::text || '/avatar.jpg', tests.u(1));
select tests.check('photos: a member cannot upload into someone else''s folder',
  tests.err(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'profile-photos', tests.u(2)::text || '/x.jpg')) = '42501');
select tests.check('photos: nobody uploads to the retired public bucket',
  tests.err(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'tecap-profile-photos', tests.u(1)::text || '/x.jpg')) = '42501');
select tests.login(tests.u(2));
select tests.check('photos: a matched person sees the partner''s photo even when they are hidden',
  tests.n(format('select 1 from storage.objects where name like %L', tests.u(1)::text || '/%')) = 1);
select tests.login(tests.u(3));
select tests.check('photos: a stranger cannot see a hidden profile''s photo',
  tests.n(format('select 1 from storage.objects where name like %L', tests.u(1)::text || '/%')) = 0);
select tests.login(tests.u(1));
update public.profiles set discover_visible = true where id = tests.u(1);
select tests.login(tests.u(3));
select tests.check('photos: a visible same-zone profile''s photo is readable',
  tests.n(format('select 1 from storage.objects where name like %L', tests.u(1)::text || '/%')) = 1);
select tests.login(tests.u(4));
select tests.check('photos: another zone cannot read it',
  tests.n(format('select 1 from storage.objects where name like %L', tests.u(1)::text || '/%')) = 0);
select tests.anon();
select tests.check('photos: anonymous users read nothing', tests.n('select 1 from storage.objects') = 0);

-- ---------------------------------------------------------------------------------------
-- Profile integrity
-- ---------------------------------------------------------------------------------------
select tests.login(tests.u(1));
select tests.check('profile: a member cannot make themselves admin',
  tests.err(format('update public.profiles set role = %L where id = %L', 'admin', tests.u(1))) = '42501');
select tests.check('profile: a member cannot set their own 18+ verification',
  tests.err(format('update public.profiles set is_18_plus_verified = false where id = %L', tests.u(1))) = '42501');
select tests.check('profile: a third-party image URL is refused as avatar',
  tests.err(format('update public.profiles set avatar_path = %L where id = %L', 'https://tracker.example/p.png', tests.u(1))) = '22023');
select tests.check('profile: a path into someone else''s folder is refused',
  tests.err(format('update public.profiles set avatar_path = %L where id = %L', tests.u(2)::text || '/avatar.jpg', tests.u(1))) = '22023');
select tests.check('profile: a path with .. is refused',
  tests.err(format('update public.profiles set avatar_path = %L where id = %L', tests.u(1)::text || '/../x.jpg', tests.u(1))) = '22023');
select tests.check('profile: a file in the member''s own folder is accepted',
  tests.err(format('update public.profiles set avatar_path = %L where id = %L', tests.u(1)::text || '/avatar.jpg', tests.u(1))) is null);
select tests.login(tests.u(7));
select tests.check('profile: a new member can create a profile from what they typed',
  tests.err(format('insert into public.profiles (id, first_name, birth_date, city, city_slug) values (%L, %L, %L, %L, %L)', tests.u(7), 'Nina', '2000-01-01', 'Saint-Brieuc', 'saint-brieuc')) is null);
-- Separate statement: a statement cannot see rows inserted by a function it calls.
select tests.check('profile: role and 18+ verification are set by the server',
  (select role::text || is_18_plus_verified::text from public.profiles where id = tests.u(7)) = 'usertrue');
select tests.login(tests.u(8));
select tests.check('profile: a minor cannot create a profile',
  tests.err(format('insert into public.profiles (id, first_name, birth_date, city) values (%L, %L, %L, %L)', tests.u(8), 'Kid', (current_date - interval '15 years')::date, 'Saint-Brieuc')) = '23514');
select tests.check('profile: nobody creates a profile for someone else',
  tests.err(format('insert into public.profiles (id, first_name, birth_date, city) values (%L, %L, %L, %L)', tests.u(30) , 'Eve', '2000-01-01', 'Saint-Brieuc')) = '42501');

-- ---------------------------------------------------------------------------------------
-- Zone waitlist (anonymous)
-- ---------------------------------------------------------------------------------------
select tests.anon();
select tests.check('waitlist: an adult joins a zone',
  tests.err('select public.join_zone_waitlist(''guingamp'', ''Léa'', 25::smallint, ''lea@example.test'', true)') is null);
select public.join_zone_waitlist('guingamp', 'Léa', 25::smallint, 'LEA@example.test', true);
select public.join_zone_waitlist('guingamp', 'Tom', 30::smallint, 'tom@example.test', true);
select tests.logout();
select tests.check('waitlist: the same email is stored once, with the date of the consent',
  (select count(*) from public.preinscriptions where lower(city) = 'guingamp') = 2
  and (select count(*) from public.preinscriptions where lower(city) = 'guingamp' and consent_launch_at is not null) = 2);
select tests.anon();
select tests.check('waitlist: minors are refused',
  tests.err('select public.join_zone_waitlist(''guingamp'', ''Kid'', 17::smallint, ''kid@example.test'', true)') = '22023');
select tests.check('waitlist: consent is required',
  tests.err('select public.join_zone_waitlist(''guingamp'', ''Léa'', 25::smallint, ''x@example.test'', false)') = '22023');
select tests.check('waitlist: an unknown zone is refused',
  tests.err('select public.join_zone_waitlist(''atlantis'', ''Léa'', 25::smallint, ''y@example.test'', true)') = '22023');
select tests.check('waitlist: unconfirmed addresses are not counted (0020)',
  (public.get_zone_waitlist_status('guingamp') ->> 'count')::int = 0
  and (public.get_zone_waitlist_status('guingamp') ->> 'cityOpen')::boolean = false);
select tests.check('waitlist: anonymous users cannot read the sign-ups',
  tests.err('select * from public.preinscriptions') = '42501');
select tests.check('anonymous: private RPCs are not callable',
  tests.err(format('select public.send_catch_request(%L, %L)', tests.id('match_ab'), 'verre')) = '42501'
  and tests.err('select public.delete_own_account()') = '42501'
  and tests.err(format('select public.block_profile(%L)', tests.u(1))) = '42501');

-- ---------------------------------------------------------------------------------------
-- Account deletion
-- ---------------------------------------------------------------------------------------
select tests.login(tests.u(40));
select public.delete_own_account();
select tests.logout();
select tests.check('account deletion: the profile, matches and messages of the person are gone',
  not exists (select 1 from public.profiles where id = tests.u(40))
  and not exists (select 1 from auth.users where id = tests.u(40))
  and not exists (select 1 from public.matches where id = tests.id('match_zy'))
  and not exists (select 1 from public.messages where match_id = tests.id('match_zy')));
select tests.check('account deletion: other people''s data is untouched',
  exists (select 1 from public.profiles where id = tests.u(41))
  and exists (select 1 from public.matches where id = tests.id('match_ab')));


-- ---------------------------------------------------------------------------------------
-- TÉCAP PRO (0016): partners edit only their venue and see no individual user
--   50 partner of venue A, 51 partner of venue B, 52 admin, 53 future partner (created below)
-- ---------------------------------------------------------------------------------------
select tests.logout();
insert into auth.users (id, email)
select tests.u(n), 'user' || n || '@example.test' from unnest(array[50,51,52,53]) n;
insert into public.profiles (id, first_name, birth_date, city, city_slug, bio, discover_visible,
                             is_18_plus_verified, role)
select tests.u(n), 'P' || n, date '1990-01-01', 'Saint-Brieuc', 'saint-brieuc', 'bio', false, true,
       case n when 50 then 'partner' when 51 then 'partner' when 52 then 'admin' else 'user' end::public.user_role
from unnest(array[50,51,52,53]) n;
insert into public.venues (name, city_slug, description, plan, is_published, is_promoted)
values ('Venue A', 'saint-brieuc', 'a', 'launch', true, false),
       ('Venue B', 'saint-brieuc', 'b', 'premium', true, true),
       ('Venue Draft', 'saint-brieuc', 'd', null, false, false);
insert into tests.ctx select 'venue_a', id from public.venues where name = 'Venue A';
insert into tests.ctx select 'venue_b', id from public.venues where name = 'Venue B';
insert into tests.ctx select 'venue_d', id from public.venues where name = 'Venue Draft';
insert into public.venue_members (venue_id, user_id)
values (tests.id('venue_a'), tests.u(50)), (tests.id('venue_b'), tests.u(51)), (tests.id('venue_d'), tests.u(51));
insert into public.events (name, city, venue, starts_at, ends_at, is_published, venue_id)
values ('Soirée B', 'x', 'x', now() + interval '1 day', now() + interval '2 days', true, tests.id('venue_b')),
       ('Soirée brouillon', 'x', 'x', now() + interval '1 day', now() + interval '2 days', true, tests.id('venue_d')),
       ('Soirée passée', 'x', 'x', now() - interval '3 days', now() - interval '2 days', true, tests.id('venue_b')),
       ('Soirée TÉCAP', 'Saint-Brieuc', 'Staff', now() + interval '1 day', now() + interval '2 days', true, null);
insert into public.offers (venue_id, title, valid_until, is_published)
values (tests.id('venue_b'), 'Offre B', now() + interval '2 days', true),
       (tests.id('venue_b'), 'Offre expirée', now() + interval '1 second', true),
       (tests.id('venue_d'), 'Offre brouillon', now() + interval '2 days', true);
update public.offers set valid_from = now() - interval '2 days' where title = 'Offre expirée';
update public.offers set valid_until = now() - interval '1 day' where title = 'Offre expirée';

select tests.login(tests.u(52));
create temp table tests_admin_is_staff as select public.is_staff_or_admin() as ok;
grant all on tests_admin_is_staff to public;
select tests.login(tests.u(50));
select tests.check('pro: partner is no longer staff, admin still is',
  not public.is_staff_or_admin() and (select ok from tests_admin_is_staff));

-- Venue: own vs foreign
select tests.login(tests.u(50));
update public.venues set description = 'Nouvelle description', hours = 'Ven-Sam 18h-2h', vibe = 'Cocktails'
  where id = tests.id('venue_a');
select tests.check('pro: a partner edits their own venue',
  (select description from public.venues where id = tests.id('venue_a')) = 'Nouvelle description');
update public.venues set description = 'piraté' where id = tests.id('venue_b');
select tests.check('pro: a partner cannot edit another venue',
  (select description from public.venues where id = tests.id('venue_b')) = 'b');
update public.venues set plan = 'premium', is_published = false, is_promoted = true, city_slug = 'guingamp'
  where id = tests.id('venue_a');
select tests.check('pro: plan, publication, spotlight and city are admin-only',
  (select plan::text || is_published::text || is_promoted::text || city_slug
   from public.venues where id = tests.id('venue_a')) = 'launchtruefalsesaint-brieuc');
select tests.check('pro: a photo path must be inside the venue folder',
  tests.err(format('update public.venues set photo_paths = array[%L] where id = %L',
                   tests.id('venue_b')::text || '/x.jpg', tests.id('venue_a'))) = '42501'
  and tests.err(format('update public.venues set photo_paths = array[%L] where id = %L',
                       tests.id('venue_a')::text || '/x.jpg', tests.id('venue_a'))) is null);
delete from public.venues where id = tests.id('venue_a');
select tests.check('pro: a partner cannot create or delete venues',
  tests.err('insert into public.venues (name, city_slug) values (''Neuf'', ''saint-brieuc'')') = '42501'
  and exists (select 1 from public.venues where id = tests.id('venue_a')));
select tests.check('pro: a partner cannot make themselves member of a venue or admin',
  tests.err(format('insert into public.venue_members values (%L, %L)', tests.id('venue_b'), tests.u(50))) = '42501'
  and tests.err(format('select public.admin_add_venue_member(%L, %L)', tests.id('venue_b'), tests.u(50))) = '42501');
select tests.check('pro: a partner cannot change their own role',
  tests.err(format('update public.profiles set role = ''admin'' where id = %L', tests.u(50))) = '42501'
  and (select role::text from public.profiles where id = tests.u(50)) = 'partner');

-- Events
insert into public.events (name, city, venue, starts_at, ends_at, is_published, venue_id)
values ('Soirée A', 'Paris', 'Autre nom', now() + interval '3 days', now() + interval '4 days', true, tests.id('venue_a'));
select tests.check('pro: an event of a venue takes that venue''s name and city',
  (select venue || '/' || city from public.events where name = 'Soirée A') = 'Venue A/Saint-Brieuc');
select tests.check('pro: a partner cannot publish an event for another venue',
  tests.err(format('insert into public.events (name, city, venue, starts_at, ends_at, venue_id)
                    values (''Vol'', ''x'', ''x'', now(), now() + interval ''1 hour'', %L)', tests.id('venue_b'))) = '42501');
select tests.check('pro: a partner cannot create an event without a venue',
  tests.err('insert into public.events (name, city, venue, starts_at, ends_at)
             values (''Libre'', ''x'', ''x'', now(), now() + interval ''1 hour'')') = '42501');
update public.events set name = 'piraté' where name = 'Soirée B';
update public.events set name = 'piraté' where name = 'Soirée TÉCAP';
select tests.check('pro: a partner cannot edit other events',
  (select count(*) from public.events where name = 'piraté') = 0);
select tests.check('pro: a partner cannot move an event to another venue',
  tests.err(format('update public.events set venue_id = %L where name = ''Soirée A''', tests.id('venue_b'))) = '42501'
  and exists (select 1 from public.events where name = 'Soirée A' and venue_id = tests.id('venue_a')));
select tests.check('pro: a partner cannot write points of interest',
  tests.err('insert into public.points_of_interest (city_slug, category, name, subtitle, description, latitude, longitude, accent, icon, action)
             values (''saint-brieuc'', ''bar'', ''Faux'', ''x'', ''x'', 48.5, -2.7, ''pink'', ''x'', ''outings'')') = '42501');

-- Offers
insert into public.offers (venue_id, title, valid_until) values (tests.id('venue_a'), 'Offre A', now() + interval '2 days');
select tests.check('pro: a partner creates an offer for their venue only',
  tests.err(format('insert into public.offers (venue_id, title, valid_until) values (%L, ''Vol'', now() + interval ''1 day'')',
                   tests.id('venue_b'))) = '42501');
select tests.check('pro: a partner never sees individual users',
  tests.n(format('select 1 from public.profiles where id = %L', tests.u(1))) = 0
  and tests.n(format('select 1 from public.user_location_private where user_id = %L', tests.u(1))) = 0
  and tests.n('select 1 from public.messages') = 0);

-- Storage: venue photos
select tests.check('pro: venue photos can be written in the own venue folder only',
  tests.err(format('insert into storage.objects (bucket_id, name) values (''venue-photos'', %L)', tests.id('venue_a')::text || '/1.jpg')) is null
  and tests.err(format('insert into storage.objects (bucket_id, name) values (''venue-photos'', %L)', tests.id('venue_b')::text || '/1.jpg')) = '42501'
  and tests.err('insert into storage.objects (bucket_id, name) values (''venue-photos'', ''nope/1.jpg'')') = '42501');

-- What users see
select tests.login(tests.u(1));
select tests.check('pro: a user sees published venues only',
  tests.n('select 1 from public.venues') = 2);
select tests.check('pro: a user sees upcoming events of published venues only',
  (select count(*) from public.events where venue_id is not null) = 3
  and not exists (select 1 from public.events where name = 'Soirée brouillon'));
select tests.check('pro: a user cannot edit a venue',
  tests.err(format('update public.venues set name = ''x'' where id = %L', tests.id('venue_a'))) is null
  and (select name from public.venues where id = tests.id('venue_a')) = 'Venue A');
select tests.check('pro: a user cannot publish an event for a venue',
  tests.err(format('insert into public.events (name, city, venue, starts_at, ends_at, venue_id)
                    values (''xx'', ''x'', ''x'', now(), now() + interval ''1 hour'', %L)', tests.id('venue_a'))) = '42501');
select tests.check('pro: a user cannot create an offer',
  tests.err(format('insert into public.offers (venue_id, title, valid_until) values (%L, ''xxx'', now() + interval ''1 day'')', tests.id('venue_a'))) = '42501');
select tests.check('pro: the feed has active content of published venues, flagged when promoted',
  jsonb_array_length(public.get_partner_feed('saint-brieuc') -> 'events') = 2
  and jsonb_array_length(public.get_partner_feed('saint-brieuc') -> 'offers') = 2
  and (public.get_partner_feed('saint-brieuc') -> 'events' -> 0 ->> 'promoted')::boolean
  and jsonb_array_length(public.get_partner_feed('guingamp') -> 'events') = 0);
select tests.check('pro: the feed carries no user information',
  public.get_partner_feed('saint-brieuc')::text !~* 'user_id|first_name|latitude|email');

-- Admin assignment
select tests.login(tests.u(52));
select public.admin_create_venue('Venue C', 'saint-brieuc', tests.u(53), 'evenings');
select tests.check('pro: an admin creates a venue and assigns its partner',
  (select role::text from public.profiles where id = tests.u(53)) = 'partner'
  and exists (select 1 from public.venue_members m join public.venues v on v.id = m.venue_id
              where m.user_id = tests.u(53) and v.name = 'Venue C' and v.plan = 'evenings'));
select tests.login(tests.u(1));
select tests.check('pro: a regular user cannot assign venues',
  tests.err(format('select public.admin_create_venue(''Piraté'', ''saint-brieuc'', %L)', tests.u(1))) = '42501');
select tests.login(tests.u(52));
select public.admin_remove_venue_member((select id from public.venues where name = 'Venue C'), tests.u(53));
select tests.check('pro: removing the last venue returns the partner to a regular user',
  (select role::text from public.profiles where id = tests.u(53)) = 'user'
  and not exists (select 1 from public.venue_members where user_id = tests.u(53)));
select tests.anon();
select tests.check('pro: anonymous users reach nothing of TÉCAP PRO',
  tests.err('select public.get_partner_feed(''saint-brieuc'')') = '42501'
  and tests.err(format('select public.admin_create_venue(''x'', ''saint-brieuc'', %L)', tests.u(1))) = '42501');


-- ---------------------------------------------------------------------------------------
-- Notifications: a person deletes their own, never someone else's (0017)
-- ---------------------------------------------------------------------------------------
select tests.logout();
insert into public.notifications (user_id, type, title, body)
select tests.u(u), 'system', 'n' || u || '-' || i, 'corps'
from unnest(array[1, 2]) u, generate_series(1, 3) i;

select tests.login(tests.u(1));
select tests.check('notifications: a person sees only their own',
  tests.n('select 1 from public.notifications where title like ''n%-%''') = 3
  and tests.n('select 1 from public.notifications where user_id <> auth.uid()') = 0);
delete from public.notifications where title = 'n1-1';
delete from public.notifications where title = 'n2-1';
select tests.check('notifications: deleting one removes only an own row',
  (select count(*) from public.notifications where title like 'n1-%') = 2
  and not exists (select 1 from public.notifications where title = 'n1-1'));
select tests.check('notifications: someone else''s notification cannot be deleted',
  (select count(*) from public.notifications where user_id = tests.u(2)) = 0);
delete from public.notifications;
select tests.check('notifications: delete all removes every own row',
  (select count(*) from public.notifications) = 0);
select tests.logout();
select tests.check('notifications: other people''s rows survive a delete-all',
  (select count(*) from public.notifications where title like 'n2-%') = 3);
select tests.anon();
select tests.err('delete from public.notifications');
select tests.logout();
select tests.check('notifications: anonymous users can delete nothing',
  (select count(*) from public.notifications where title like 'n2-%') = 3);

-- ---------------------------------------------------------------------------------------
-- Rich profiles (0018): own fields only, visibility like the photos, real visits only
--   60 owner, 61 same city, 62 other city
-- ---------------------------------------------------------------------------------------
select tests.logout();
insert into auth.users (id, email)
select tests.u(n), 'user' || n || '@example.test' from unnest(array[60,61,62]) n;
insert into public.profiles (id, first_name, birth_date, city, city_slug, bio, discover_visible, is_18_plus_verified)
select tests.u(n), 'P' || n, date '1990-01-01',
       case n when 62 then 'Guingamp' else 'Saint-Brieuc' end,
       case n when 62 then 'guingamp' else 'saint-brieuc' end, 'bio', true, true
from unnest(array[60,61,62]) n;

select tests.login(tests.u(60));
update public.profiles set occupation = 'Architecte', favorite_outing = 'Concert',
  interests = array['Surf', 'Cuisine'], favorite_places = array['Le Chai'] where id = tests.u(60);
select tests.check('profile: a person fills their own info fields',
  (select occupation from public.profiles where id = tests.u(60)) = 'Architecte');
select tests.check('profile: invalid values are refused by the database',
  tests.err(format('update public.profiles set interests = array[''Poker''] where id = %L', tests.u(60))) = '23514'
  and tests.err(format('update public.profiles set favorite_outing = ''Casino'' where id = %L', tests.u(60))) = '23514'
  and tests.err(format('update public.profiles set occupation = repeat(''x'', 61) where id = %L', tests.u(60))) = '23514'
  and tests.err(format('update public.profiles set favorite_places = array[''a'',''b'',''c'',''d'',''e'',''f''] where id = %L', tests.u(60))) = '23514');
insert into public.profile_photos (user_id, object_path, sort_order)
select tests.u(60), tests.u(60)::text || '/p' || i || '.jpg', i from generate_series(0, 5) i;
select tests.check('photos: at most six per person',
  tests.err(format('insert into public.profile_photos (user_id, object_path, sort_order) values (%L, %L, 6)',
                   tests.u(60), tests.u(60)::text || '/p7.jpg')) = '22023');
update public.profile_photos set caption = 'À la plage' where object_path = tests.u(60)::text || '/p0.jpg';
select tests.check('photos: a person captions their own photo',
  (select caption from public.profile_photos where object_path = tests.u(60)::text || '/p0.jpg') = 'À la plage');
select tests.check('photos: a caption has at most 200 characters',
  tests.err(format('update public.profile_photos set caption = repeat(''x'', 201) where user_id = %L', tests.u(60))) = '23514');

select tests.login(tests.u(61));
update public.profile_photos set caption = 'piraté' where user_id = tests.u(60);
select tests.check('photos: nobody else can change a caption',
  (select count(*) from public.profile_photos where user_id = tests.u(60) and caption = 'piraté') = 0
  and (select count(*) from public.profile_photos where user_id = tests.u(60) and caption = 'À la plage') = 1);
select tests.check('profile: details are visible to a person of the same city',
  (select occupation from public.get_public_profile_details(tests.u(60))) = 'Architecte');
select tests.login(tests.u(62));
select tests.check('profile: details are hidden from another city',
  tests.n(format('select * from public.get_public_profile_details(%L)', tests.u(60))) = 0);

-- Visits: only an accepted scan counts, never a self-declared pass.
select tests.logout();
insert into public.events (name, city, venue, starts_at, ends_at, is_published)
values ('Night scannée', 'Saint-Brieuc', 'Le Scan', now() - interval '2 days', now() - interval '1 day', true),
       ('Night déclarée', 'Saint-Brieuc', 'Le Faux', now() - interval '2 days', now() - interval '1 day', true);
insert into public.passes (event_id, user_id, qr_token_hash, state)
select id, tests.u(60), 'hash-' || venue, 'used' from public.events where venue in ('Le Scan', 'Le Faux');
insert into public.pass_scans (pass_id, scanned_by, outcome)
select p.id, tests.u(52), 'accepted' from public.passes p where p.qr_token_hash = 'hash-Le Scan';
select tests.login(tests.u(60));
select tests.check('visits: only scanned passes are places the person went to',
  (select string_agg(venue, ',') from public.get_my_visited_places()) = 'Le Scan');
select tests.check('visits: a person cannot write a scan record themselves',
  tests.err(format('insert into public.pass_scans (pass_id, scanned_by, outcome) select id, %L, ''accepted'' from public.passes where qr_token_hash = ''hash-Le Faux''', tests.u(60))) = '42501');
select tests.login(tests.u(61));
select tests.check('visits: nobody sees someone else''s visits',
  tests.n('select * from public.get_my_visited_places()') = 0);
select tests.anon();
select tests.check('profile: anonymous users can call neither function',
  tests.err(format('select * from public.get_public_profile_details(%L)', tests.u(60))) = '42501'
  and tests.err('select * from public.get_my_visited_places()') = '42501');
select tests.logout();

-- ---------------------------------------------------------------------------------------
-- QR codes, scans and pre-registrations (0019-0020)
--   70 partner of venue Q1, 71 partner of venue Q2, 72 plain user; 52 is the admin
-- ---------------------------------------------------------------------------------------
select tests.logout();
insert into auth.users (id, email)
select tests.u(n), 'user' || n || '@example.test' from unnest(array[70,71,72]) n;
insert into public.profiles (id, first_name, birth_date, city, city_slug, bio, discover_visible,
                             is_18_plus_verified, role)
select tests.u(n), 'P' || n, date '1990-01-01', 'Guingamp', 'guingamp', 'bio', false, true,
       case when n = 72 then 'user' else 'partner' end::public.user_role
from unnest(array[70,71,72]) n;
insert into public.venues (name, city_slug) values
  ('Le P’tit Café', 'guingamp'), ('Le P’tit Café', 'guingamp'), ('Bar Écume', 'saint-brieuc');
insert into tests.ctx select 'q1', id from public.venues where slug = 'le-p-tit-cafe';
insert into tests.ctx select 'q2', id from public.venues where slug = 'bar-ecume';
insert into public.venue_members (venue_id, user_id)
values (tests.id('q1'), tests.u(70)), (tests.id('q2'), tests.u(71));

select tests.check('qr: venue slugs are readable, unique and accent-free',
  (select string_agg(slug, ',' order by slug) from public.venues where name like 'Le P%')
    = 'le-p-tit-cafe,le-p-tit-cafe-2' and tests.id('q2') is not null);
update public.venues set slug = 'autre' where id = tests.id('q1');
select tests.check('qr: a slug is fixed once set',
  (select slug from public.venues where id = tests.id('q1')) = 'le-p-tit-cafe');

select tests.login(tests.u(52));
insert into public.venue_private (venue_id, status, contact_email)
values (tests.id('q1'), 'active', 'gerant@example.test');
create temp table tests_codes as
select public.admin_create_qr_link(tests.id('q1'), 'coaster') as code, 'q1' as venue
union all select public.admin_create_qr_link(tests.id('q2'), 'poster'), 'q2';
grant all on tests_codes to public;
select tests.check('qr: codes are 12 unguessable characters and differ',
  (select bool_and(code ~ '^[0-9a-f]{12}$') and count(distinct code) = 2 from tests_codes));

select tests.login(tests.u(72));
select tests.check('qr: a user cannot create codes, read contacts or read scans',
  tests.err(format('select public.admin_create_qr_link(%L, ''coaster'')', tests.id('q1'))) = '42501'
  and tests.n('select 1 from public.venue_private') = 0
  and tests.n('select 1 from public.qr_links') = 0
  and tests.err('select * from public.qr_scans') = '42501'
  and tests.err('select * from public.scan_salts') = '42501');
select tests.login(tests.u(70));
select tests.check('qr: a partner sees their own contact and codes only',
  tests.n('select 1 from public.venue_private') = 1 and tests.n('select 1 from public.qr_links') = 1);
select tests.check('qr: a partner cannot edit codes or the partnership status',
  tests.err('update public.qr_links set is_active = false') = '42501'
  and tests.n('select 1 from public.venue_private where status = ''active''') = 1);
update public.venue_private set status = 'prospect';
select tests.check('qr: a partner''s change of status is ignored',
  (select status::text from public.venue_private where venue_id = tests.id('q1')) = 'active');

-- Scans: counted anonymously, once per caller every ten minutes.
select tests.anon();
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.7","user-agent":"Mozilla/5.0 (iPhone)"}', true);
select tests.check('scan: a valid code says which venue it belongs to, nothing more',
  public.record_qr_scan((select code from tests_codes where venue = 'q1'))
    = '{"valid": true, "venueName": "Le P’tit Café", "citySlug": "guingamp", "cityName": "Guingamp"}'::jsonb);
select public.record_qr_scan((select code from tests_codes where venue = 'q1'));
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.8","user-agent":"Mozilla/5.0 (Linux; Android)"}', true);
select public.record_qr_scan(upper((select code from tests_codes where venue = 'q1')));
select tests.check('scan: an unknown code is simply not valid',
  public.record_qr_scan('000000000000') = '{"valid": false}'::jsonb);
select tests.logout();
select tests.check('scan: a reload counts once, another caller counts',
  (select count(*) from public.qr_scans) = 2);
select tests.check('scan: no address or agent string is stored, only salted hashes and a family',
  (select bool_and(fingerprint ~ '^[0-9a-f]{64}$' and network ~ '^[0-9a-f]{64}$') from public.qr_scans)
  and (select string_agg(device, ',' order by device) from public.qr_scans) = 'android,ios'
  and not exists (select 1 from public.qr_scans s where s::text like '%203.0.113%'));
-- Two identical phones on the same Wi-Fi: told apart by their tab value, and counted twice.
select tests.anon();
select set_config('request.headers', '{"cf-connecting-ip":"198.51.100.4","x-forwarded-for":"1.1.1.1","user-agent":"same-phone"}', true);
select public.record_qr_scan((select code from tests_codes where venue = 'q2'), 'visit-a');
select public.record_qr_scan((select code from tests_codes where venue = 'q2'), 'visit-b');
select public.record_qr_scan((select code from tests_codes where venue = 'q2'), 'visit-b');
select set_config('request.headers', '{"cf-connecting-ip":"198.51.100.4","x-forwarded-for":"9.9.9.9","user-agent":"same-phone"}', true);
select public.record_qr_scan((select code from tests_codes where venue = 'q2'), 'visit-a');
select tests.logout();
select tests.check('scan: identical phones count apart, and a forged forwarded header changes nothing',
  (select count(*) from public.qr_scans s join public.qr_links q on q.id = s.qr_link_id
   where q.venue_id = tests.id('q2')) = 2);

-- Sign-up: separate consents, adults only, one per person, source kept.
select tests.anon();
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.20","user-agent":"a"}', true);
select tests.check('signup: created through a code',
  public.register_preregistration('Nina', 24::smallint, 'Nina@Example.test', 'guingamp',
    true, true, false, false, '06 12 34 56 78', (select code from tests_codes where venue = 'q1'))
  = '{"status": "created"}'::jsonb);
select tests.check('signup: adults, terms, a real address and a phone for texts are required',
  tests.err('select public.register_preregistration(''K'', 17::smallint, ''k@example.test'', ''guingamp'', true)') = '22023'
  and tests.err('select public.register_preregistration(''K'', 20::smallint, ''k@example.test'', ''guingamp'', false)') = '22023'
  and tests.err('select public.register_preregistration(''K'', 20::smallint, ''pas-un-mail'', ''guingamp'', true)') = '22023'
  and tests.err('select public.register_preregistration(''K'', 20::smallint, ''k@example.test'', ''guingamp'', true, false, true)') = '22023'
  and tests.err('select public.register_preregistration(''K'', 20::smallint, ''k@example.test'', ''guingamp'', true, false, false, false, ''abc'')') = '22023');
select tests.check('signup: the same address or phone is not counted twice and reveals nothing',
  public.register_preregistration('Autre', 30::smallint, 'nina@example.test', 'saint-brieuc', true,
    false, false, false, null, (select code from tests_codes where venue = 'q2'))
    = '{"status": "already_registered"}'::jsonb
  and public.register_preregistration('Autre', 30::smallint, 'autre@example.test', 'guingamp', true,
    false, false, false, '+33 (0)6 12 34 56 78') = '{"status": "already_registered"}'::jsonb);
select tests.check('signup: a robot filling the hidden field gets the same answer and nothing is stored',
  public.register_preregistration('Bot', 30::smallint, 'bot@example.test', 'guingamp', true,
    false, false, false, null, null, 'http://spam.test') = '{"status": "created"}'::jsonb);
select tests.logout();
select tests.check('signup: one row, first source kept, each consent separate',
  (select count(*) from public.preinscriptions where email in ('nina@example.test', 'autre@example.test', 'bot@example.test')) = 1
  and (select venue_id = tests.id('q1') and source = 'qr' and phone_normalized = '+33612345678'
          and consent_terms_at is not null and consent_launch_at is not null
          and consent_sms_at is null and consent_partners_at is null
          and email_validated_at is null and status = 'PREINSCRIT'
       from public.preinscriptions where email = 'nina@example.test'));
select tests.anon();
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.30","user-agent":"b"}', true);
select public.register_preregistration('R', 30::smallint, 'r' || i || '@example.test', 'saint-brieuc', true)
from generate_series(1, 5) i;
select tests.check('signup: one device is limited to five an hour',
  public.register_preregistration('R', 30::smallint, 'r6@example.test', 'saint-brieuc', true)
    = '{"status": "rate_limited"}'::jsonb);

select set_config('request.headers', '{"x-forwarded-for":"203.0.113.30","user-agent":"another-phone"}', true);
select tests.check('signup: another phone on the same Wi-Fi can still sign up',
  public.register_preregistration('S', 30::smallint, 's1@example.test', 'saint-brieuc', true)
    = '{"status": "created"}'::jsonb);

-- Confirmation: the token is for the server, the click is public, and it counts once.
select tests.check('confirm: a browser can never obtain a token',
  tests.err('select public.issue_confirmation_token(''nina@example.test'')') = '42501');
select tests.service();
create temp table tests_token as select public.issue_confirmation_token('NINA@example.test') as token;
grant all on tests_token to public;
select tests.logout();
select tests.check('confirm: only a hash of the token is stored',
  (select confirm_token_hash <> (select token from tests_token) and length(confirm_token_hash) = 64
   from public.preinscriptions where email = 'nina@example.test'));
select tests.anon();
select tests.check('confirm: a wrong token does nothing, the right one works once',
  public.confirm_preregistration('faux') = '{"status": "invalid"}'::jsonb
  and public.confirm_preregistration((select token from tests_token)) = '{"status": "confirmed"}'::jsonb
  and public.confirm_preregistration((select token from tests_token)) = '{"status": "invalid"}'::jsonb);
select tests.check('confirm: the zone counter now includes the confirmed person only',
  (public.get_zone_waitlist_status('guingamp') ->> 'count')::int = 1);
select tests.service();
create temp table tests_token2 as select public.issue_confirmation_token('r1@example.test') as token;
grant all on tests_token2 to public;
select tests.logout();
update public.preinscriptions set confirm_token_expires_at = now() - interval '1 minute' where email = 'r1@example.test';
select tests.anon();
select tests.check('confirm: an expired token does not validate',
  public.confirm_preregistration((select token from tests_token2)) = '{"status": "expired"}'::jsonb);

-- Figures: admin sees everything aggregated, a partner their own venue, nobody else anything.
select tests.login(tests.u(52));
select tests.check('figures: scans, sign-ups, confirmed and conversion per venue, ranked',
  (select venue_id = tests.id('q1') and scans = 2 and registrations = 1 and validated = 1 and conversion = 0.5
   from public.admin_venue_ranking() limit 1)
  and (select count(*) from public.admin_venue_ranking(p_city_slug => 'saint-brieuc')
       where city_slug <> 'saint-brieuc') = 0
  and (select scans from public.admin_venue_ranking(p_to => now() - interval '1 day')
       where venue_id = tests.id('q1')) = 0);
select tests.check('figures: the global counter includes sign-ups without a code',
  (public.admin_global_counter() ->> 'scans')::int = 4
  and (public.admin_global_counter() ->> 'validated')::int = 1
  and (public.admin_global_counter() ->> 'registrations')::int >= 6);
select tests.login(tests.u(70));
select tests.check('figures: a partner gets their own venue only, as counts',
  (select count(*) = 1 and bool_and(venue_id = tests.id('q1') and scans = 2 and validated = 1)
   from public.get_my_venue_stats()));
select tests.check('figures: a partner reads no sign-up and no global figure',
  tests.err('select * from public.preinscriptions') = '42501'
  and tests.err('select * from public.admin_venue_ranking()') = '42501'
  and tests.err('select public.admin_global_counter()') = '42501'
  and tests.err('select public.admin_anonymize_preregistration(''nina@example.test'')') = '42501'
  and (select to_jsonb(s)::text !~* 'email|first_name|phone|@' from public.get_my_venue_stats() s));
select tests.login(tests.u(72));
select tests.check('figures: a user gets nothing', tests.n('select * from public.get_my_venue_stats()') = 0);

-- Revocation keeps the history; removal on request keeps the count.
select tests.login(tests.u(52));
select public.admin_revoke_qr_link((select id from public.qr_links where venue_id = tests.id('q1')));
select tests.check('revoke: past scans and sign-ups stay counted',
  (select scans = 2 and validated = 1 from public.admin_venue_ranking() where venue_id = tests.id('q1')));
select tests.anon();
select tests.check('revoke: the old code no longer works',
  public.record_qr_scan((select code from tests_codes where venue = 'q1')) = '{"valid": false}'::jsonb);
select tests.login(tests.u(52));
update public.venue_private set status = 'prospect';
insert into public.venue_private (venue_id, status) values (tests.id('q2'), 'paused');
select tests.anon();
select tests.check('pause: the code of a paused venue stops answering',
  public.record_qr_scan((select code from tests_codes where venue = 'q2')) = '{"valid": false}'::jsonb);
select tests.login(tests.u(52));
select tests.check('removal: personal data goes on request',
  public.admin_anonymize_preregistration('nina@example.test'));
select tests.logout();
select tests.check('removal: nothing identifying is left, the confirmed count stays',
  not exists (select 1 from public.preinscriptions p where p::text ilike '%nina%' or p.phone_normalized = '+33612345678')
  and (select count(*) from public.preinscriptions where venue_id = tests.id('q1') and email_validated_at is not null) = 1);
select set_config('request.headers', '', true);

-- Regeneration (0021): a new code for the same venue and support, the old one dead, history kept.
select tests.login(tests.u(52));
update public.venue_private set status = 'active' where venue_id = tests.id('q2');
create temp table tests_regen as
select public.admin_regenerate_qr_link((select id from public.qr_links where venue_id = tests.id('q2'))) as code;
grant all on tests_regen to public;
select tests.check('regenerate: a new code of the same venue and support, the old link revoked',
  (select code ~ '^[0-9a-f]{12}$' and code <> (select code from tests_codes where venue = 'q2') from tests_regen)
  and (select count(*) = 2 and count(*) filter (where is_active) = 1
              and bool_and(support = 'poster') and bool_and(venue_id = tests.id('q2'))
       from public.qr_links where venue_id = tests.id('q2'))
  and (select revoked_at is not null from public.qr_links
       where code = (select code from tests_codes where venue = 'q2')));
select tests.check('regenerate: the venue totals and the old link counts do not move',
  (select scans = 2 from public.admin_venue_ranking() where venue_id = tests.id('q2'))
  and (select scans = 2 and not is_active from public.admin_qr_links(tests.id('q2'))
       where code = (select code from tests_codes where venue = 'q2'))
  and (select scans = 0 and is_active from public.admin_qr_links(tests.id('q2'))
       where code = (select code from tests_regen)));
-- The whole suite runs in one transaction, so every created_at is the same instant: give the
-- new code a later one, as it would have in real life, or the order would depend on random ids.
select tests.logout();
update public.qr_links set created_at = now() + interval '1 minute'
where code = (select code from tests_regen);
select tests.login(tests.u(52));
select tests.check('list: newest first, counts of sign-ups and confirmations per code',
  (select code = (select code from tests_regen) from public.admin_qr_links(tests.id('q2')) limit 1)
  and (select registrations = 1 and validated = 1 and not is_active
       from public.admin_qr_links(tests.id('q1')) limit 1)
  and (select count(*) >= 3 from public.admin_qr_links()));
select tests.check('regenerate: an unknown link is refused',
  tests.err('select public.admin_regenerate_qr_link(gen_random_uuid())') = '22023');
select tests.anon();
select tests.check('regenerate: the old code is dead, the new one scans',
  public.record_qr_scan((select code from tests_codes where venue = 'q2')) = '{"valid": false}'::jsonb
  and (public.record_qr_scan((select code from tests_regen)) ->> 'valid') = 'true');
select tests.login(tests.u(52));
select tests.check('regenerate: the scan landed on the new code only',
  (select scans = 1 from public.admin_qr_links(tests.id('q2')) where code = (select code from tests_regen))
  and (select scans = 2 from public.admin_qr_links(tests.id('q2'))
       where code = (select code from tests_codes where venue = 'q2')));
select tests.login(tests.u(70));
select tests.check('regenerate and list: partners and users are refused',
  tests.err(format('select public.admin_regenerate_qr_link(%L)', (select id from public.qr_links limit 1))) = '42501'
  and tests.err('select * from public.admin_qr_links()') = '42501');
select tests.login(tests.u(72));
select tests.check('regenerate and list: users are refused too',
  tests.err('select * from public.admin_qr_links()') = '42501');
select tests.anon();
select tests.check('regenerate and list: anonymous callers are refused',
  tests.err('select * from public.admin_qr_links()') = '42501'
  and tests.err('select public.admin_regenerate_qr_link(gen_random_uuid())') = '42501');
select tests.logout();
select set_config('request.headers', '', true);

-- Venue management (lot 4): only TÉCAP creates and edits venues and their partnership status.
select tests.login(tests.u(52));
create temp table tests_new_venue as
with created as (
  insert into public.venues (name, city_slug, plan, is_published)
  values ('Le Zinc', 'saint-brieuc', 'launch', false) returning id, slug
)
select id, slug from created;
grant all on tests_new_venue to public;
insert into public.venue_private (venue_id, status, contact_name, contact_email)
values ((select id from tests_new_venue), 'prospect', 'Marie', 'marie@example.test');
select tests.check('venues: an admin creates a prospect venue without an owner, its slug comes from the database',
  (select slug = 'le-zinc' from tests_new_venue)
  and (select count(*) = 0 from public.venue_members where venue_id = (select id from tests_new_venue))
  and (select status::text = 'prospect' from public.venue_private where venue_id = (select id from tests_new_venue)));
update public.venue_private set status = 'active', contact_phone = '0296000000'
where venue_id = (select id from tests_new_venue);
update public.venues set plan = 'premium', is_published = true where id = (select id from tests_new_venue);
select tests.check('venues: an admin sets the status, the plan and the publication',
  (select status::text = 'active' and contact_phone = '0296000000'
   from public.venue_private where venue_id = (select id from tests_new_venue))
  and (select plan::text = 'premium' and is_published from public.venues where id = (select id from tests_new_venue)));
select tests.check('venues: the figures of a venue with no scan are zero, conversion empty',
  (select scans = 0 and registrations = 0 and validated = 0 and conversion is null
   from public.admin_venue_ranking() where venue_id = (select id from tests_new_venue)));
select tests.login(tests.u(70));
select tests.check('venues: a partner cannot create a venue or a partnership record',
  tests.err('insert into public.venues (name, city_slug) values (''Autre bar'', ''saint-brieuc'')') = '42501'
  and tests.err(format('insert into public.venue_private (venue_id, status) values (%L, ''active'')', (select id from tests_new_venue))) = '42501'
  and tests.n(format('select 1 from public.venue_private where venue_id = %L', (select id from tests_new_venue))) = 0);
select tests.login(tests.u(72));
select tests.check('venues: a user cannot create a venue or a partnership record either',
  tests.err('insert into public.venues (name, city_slug) values (''Autre bar'', ''saint-brieuc'')') = '42501'
  and tests.err(format('insert into public.venue_private (venue_id, status) values (%L, ''active'')', (select id from tests_new_venue))) = '42501');
select tests.logout();

-- TÉCAP PRO v1 (0022): venue sheet, owner or staff, offers, "interested / going".
--   venue A: partner 50 (owner), venue B: partner 51, venue D (draft): 51, plain users 1 and 2, admin 52
select tests.login(tests.u(50));
update public.venues set category = 'bar', latitude = 48.5136, longitude = -2.7603,
  phone = '02 96 00 00 00', website = 'https://exemple.fr', practical_info = 'Terrasse chauffée'
where id = tests.id('venue_a');
select tests.check('v1 sheet: a partner sets category, coordinates, contact and practical info',
  (select category::text = 'bar' and latitude = 48.5136 and website = 'https://exemple.fr'
   from public.venues where id = tests.id('venue_a')));
select tests.check('v1 sheet: a website that is not http(s), a lone latitude and a bad range are refused',
  tests.err(format('update public.venues set website = %L where id = %L', 'javascript:alert(1)', tests.id('venue_a'))) = '23514'
  and tests.err(format('update public.venues set latitude = 10, longitude = null where id = %L', tests.id('venue_a'))) = '23514'
  and tests.err(format('update public.venues set latitude = 95, longitude = 1 where id = %L', tests.id('venue_a'))) = '23514');
update public.venues set entitlements = '{"gold": true}'::jsonb, plan = 'premium'
where id = tests.id('venue_a');
select tests.check('v1 sheet: a partner cannot change entitlements or the plan',
  (select entitlements = '{}'::jsonb and plan::text = 'launch' from public.venues where id = tests.id('venue_a')));
select tests.check('v1 sheet: a logo outside the venue folder is refused, inside is accepted',
  tests.err(format('update public.venues set logo_path = %L where id = %L', tests.id('venue_b')::text || '/logo.png', tests.id('venue_a'))) = '42501'
  and tests.err(format('update public.venues set logo_path = %L where id = %L', tests.id('venue_a')::text || '/logo.png', tests.id('venue_a'))) is null);

-- Offers: a type, and an event of the same venue only.
select tests.logout();
insert into public.events (name, city, venue, starts_at, ends_at, is_published, venue_id)
values ('V1 Soirée A', 'x', 'x', now() + interval '3 days', now() + interval '4 days', true, tests.id('venue_a')),
       ('V1 Soirée B', 'x', 'x', now() + interval '3 days', now() + interval '4 days', true, tests.id('venue_b'));
insert into tests.ctx select 'v1_event_a', id from public.events where name = 'V1 Soirée A';
insert into tests.ctx select 'v1_event_b', id from public.events where name = 'V1 Soirée B';
select tests.login(tests.u(50));
insert into public.offers (venue_id, title, valid_until, kind, event_id)
values (tests.id('venue_a'), 'Happy hour', now() + interval '5 days', 'happy_hour', null),
       (tests.id('venue_a'), 'Offre soirée', now() + interval '5 days', 'event', tests.id('v1_event_a'));
select tests.check('v1 offers: a type is kept, an offer may point to an event of its venue',
  (select count(*) = 2 and bool_or(kind = 'happy_hour') and bool_or(event_id = tests.id('v1_event_a'))
   from public.offers where venue_id = tests.id('venue_a') and title in ('Happy hour', 'Offre soirée')));
select tests.check('v1 offers: an event of another venue is refused',
  tests.err(format('insert into public.offers (venue_id, title, valid_until, kind, event_id) values (%L, %L, now() + interval ''1 day'', ''event'', %L)',
    tests.id('venue_a'), 'Offre piratée', tests.id('v1_event_b'))) = '22023');

-- Owner or staff.
select tests.login(tests.u(51));
select tests.check('v1 members: a member who is not an admin cannot set roles',
  tests.err(format('select public.admin_set_member_role(%L, %L, ''staff'')', tests.id('venue_b'), tests.u(51))) = '42501');
select tests.login(tests.u(52));
-- A venue keeps an owner (0023), so a second one is added before demoting the first.
select public.admin_add_venue_member(tests.id('venue_b'), tests.u(3));
select public.admin_set_member_role(tests.id('venue_b'), tests.u(51), 'staff');
select tests.check('v1 members: roles are validated and the member must exist',
  tests.err(format('select public.admin_set_member_role(%L, %L, ''boss'')', tests.id('venue_b'), tests.u(51))) = '22023'
  and tests.err(format('select public.admin_set_member_role(%L, %L, ''staff'')', tests.id('venue_b'), tests.u(1))) = '22023');
select tests.login(tests.u(51));
update public.venues set description = 'modifié par le staff' where id = tests.id('venue_b');
insert into public.offers (venue_id, title, valid_until) values (tests.id('venue_b'), 'Offre du staff', now() + interval '1 day');
select tests.check('v1 members: staff cannot edit the venue sheet but still manage offers',
  (select description = 'b' from public.venues where id = tests.id('venue_b'))
  and tests.n(format('select 1 from public.offers where venue_id = %L and title = ''Offre du staff''', tests.id('venue_b'))) = 1);
select tests.login(tests.u(52));
select public.admin_set_member_role(tests.id('venue_b'), tests.u(51), 'owner');
select public.admin_remove_venue_member(tests.id('venue_b'), tests.u(3));
select tests.login(tests.u(51));
update public.venues set description = 'modifié par le gérant' where id = tests.id('venue_b');
select tests.check('v1 members: an owner edits the sheet again',
  (select description = 'modifié par le gérant' from public.venues where id = tests.id('venue_b')));

-- "Ça m'intéresse" / "J'y vais".
select tests.login(tests.u(1));
-- (A single SELECT does not run its parts in a guaranteed order, so each step is its own statement.)
create temp table v1_states (n serial, s text);
grant all on v1_states to public;
grant usage on sequence v1_states_n_seq to public;
insert into v1_states (s) select public.set_event_interest(tests.id('v1_event_b'), 'interested');
insert into v1_states (s) select public.set_event_interest(tests.id('v1_event_b'), 'going');
select tests.check('v1 interest: one state per user and event, the last choice replaces the first',
  (select array_agg(s order by n) = array['interested', 'going'] from v1_states)
  and tests.n(format('select 1 from public.event_interest where event_id = %L', tests.id('v1_event_b'))) = 1
  and (select kind = 'going' from public.event_interest where event_id = tests.id('v1_event_b')));
select tests.login(tests.u(2));
select public.set_event_interest(tests.id('v1_event_b'), 'interested');
select tests.check('v1 interest: a user reads only their own state',
  tests.n('select 1 from public.event_interest') = 1
  and (select user_id = tests.u(2) from public.event_interest));
select tests.check('v1 interest: no direct write, bad kinds, drafts and past events are refused',
  tests.err(format('insert into public.event_interest (user_id, event_id, kind) values (%L, %L, ''going'')', tests.u(2), tests.id('v1_event_b'))) = '42501'
  and tests.err(format('update public.event_interest set kind = ''going'' where user_id = %L', tests.u(2))) = '42501'
  and tests.err(format('select public.set_event_interest(%L, ''maybe'')', tests.id('v1_event_b'))) = '22023'
  and tests.err(format('select public.set_event_interest(%L, ''going'')', (select id from public.events where name = 'Soirée brouillon'))) = '22023'
  and tests.err(format('select public.set_event_interest(%L, ''going'')', (select id from public.events where name = 'Soirée passée'))) = '22023');
insert into v1_states (s) select public.set_event_interest((select id from public.events where name = 'Soirée TÉCAP'), 'going');
select tests.check('v1 interest: an event without venue accepts interest',
  (select s = 'going' from v1_states order by n desc limit 1)
  and tests.n(format('select 1 from public.event_interest where event_id = %L', (select id from public.events where name = 'Soirée TÉCAP'))) = 1);
insert into v1_states (s) select public.set_event_interest((select id from public.events where name = 'Soirée TÉCAP'), null);
select tests.check('v1 interest: clearing the state removes it',
  (select s is null from v1_states order by n desc limit 1)
  and tests.n(format('select 1 from public.event_interest where event_id = %L', (select id from public.events where name = 'Soirée TÉCAP'))) = 0);
select tests.anon();
select tests.check('v1 interest: anonymous callers cannot set it or read the totals',
  tests.err(format('select public.set_event_interest(%L, ''going'')', tests.id('v1_event_b'))) = '42501'
  and tests.err('select * from public.get_event_interest_summary()') = '42501');

-- Totals for the pro: only their venues, no identity.
select tests.login(tests.u(51));
select tests.check('v1 interest: a partner sees totals for their own events',
  (select interested = 1 and going = 1 from public.get_event_interest_summary(tests.id('venue_b')) where event_name = 'V1 Soirée B'));
select tests.check('v1 interest: the totals carry no user column and cannot be read for another venue',
  (select pg_get_function_result('public.get_event_interest_summary(uuid)'::regprocedure) !~* 'user|email')
  and tests.err(format('select * from public.get_event_interest_summary(%L)', tests.id('venue_a'))) = '42501'
  and tests.n('select 1 from public.get_event_interest_summary() where venue_id = ' || quote_literal(tests.id('venue_a'))) = 0);
select tests.login(tests.u(1));
select tests.check('v1 interest: a plain user cannot read totals',
  tests.err(format('select * from public.get_event_interest_summary(%L)', tests.id('venue_b'))) = '42501'
  and tests.n('select 1 from public.get_event_interest_summary()') = 0);
select tests.login(tests.u(52));
select tests.check('v1 interest: an admin sees the totals of any venue',
  (select count(*) >= 1 from public.get_event_interest_summary(tests.id('venue_b'))));
select tests.logout();

-- ---------------------------------------------------------------------------------------
-- TÉCAP PRO v1 finishing (0023): owner-only files, interest limit, team management.
select tests.login(tests.u(52));
select tests.check('v1 team: the last owner of a venue cannot become staff',
  tests.err(format('select public.admin_set_member_role(%L, %L, ''staff'')', tests.id('venue_b'), tests.u(51))) = '22023');
select tests.check('v1 team: an unknown address adds nobody',
  public.admin_add_venue_member_by_email(tests.id('venue_b'), 'personne@example.test') = 'unknown_account');
create temp table v1_team (n serial, s text);
grant all on v1_team to public;
grant usage on sequence v1_team_n_seq to public;
insert into v1_team (s) select public.admin_add_venue_member_by_email(tests.id('venue_b'), ' USER3@example.test ');
insert into v1_team (s) select public.admin_add_venue_member_by_email(tests.id('venue_b'), 'user3@example.test', 'owner');
select tests.check('v1 team: an account is added by address as staff, once',
  (select array_agg(s order by n) = array['added', 'already_member'] from v1_team)
  and (select role = 'staff' from public.admin_venue_members(tests.id('venue_b')) where user_id = tests.u(3)));
select tests.check('v1 team: the admin sees owners first, with names and addresses',
  (select count(*) = 2 from public.admin_venue_members(tests.id('venue_b')))
  and (select role = 'owner' and email = 'user51@example.test'
       from public.admin_venue_members(tests.id('venue_b')) limit 1));
select tests.login(tests.u(51));
select tests.check('v1 team: a partner, even an owner, reads no team list and adds nobody',
  tests.err(format('select * from public.admin_venue_members(%L)', tests.id('venue_b'))) = '42501'
  and tests.err(format('select public.admin_add_venue_member_by_email(%L, ''user2@example.test'')', tests.id('venue_b'))) = '42501');
select tests.check('v1 files: an owner writes in their own venue folder, not in another one',
  tests.err(format('insert into storage.objects (bucket_id, name) values (''venue-photos'', %L)', tests.id('venue_b')::text || '/owner.png')) is null
  and tests.err(format('insert into storage.objects (bucket_id, name) values (''venue-photos'', %L)', tests.id('venue_a')::text || '/intrus.png')) = '42501');
select tests.login(tests.u(3));
select tests.check('v1 files: staff cannot add a file to the venue folder',
  tests.err(format('insert into storage.objects (bucket_id, name) values (''venue-photos'', %L)', tests.id('venue_b')::text || '/staff.png')) = '42501');
select tests.login(tests.u(52));
select tests.check('v1 team: the only owner cannot be removed while staff remain',
  tests.err(format('select public.admin_remove_venue_member(%L, %L)', tests.id('venue_b'), tests.u(51))) = '22023');
select public.admin_remove_venue_member(tests.id('venue_b'), tests.u(3));

-- A user may change their mind often, not endlessly.
select tests.logout();
delete from public.interest_throttle;
select tests.login(tests.u(2));
do $$
begin
  for i in 1..30 loop
    perform public.set_event_interest(tests.id('v1_event_b'), case when i % 2 = 0 then 'going' else 'interested' end);
  end loop;
end $$;
select tests.check('v1 limit: the 31st change within a minute is refused',
  tests.err(format('select public.set_event_interest(%L, ''interested'')', tests.id('v1_event_b'))) = 'PT429');
select tests.check('v1 limit: the last accepted choice stays, and the counter is not readable',
  (select kind = 'going' from public.event_interest where event_id = tests.id('v1_event_b'))
  and tests.err('select * from public.interest_throttle') = '42501');
select tests.logout();
update public.interest_throttle set window_started = now() - interval '2 minutes';
select tests.login(tests.u(2));
select tests.check('v1 limit: a minute later, the user can change again',
  tests.err(format('select public.set_event_interest(%L, null)', tests.id('v1_event_b'))) is null);
select tests.logout();

-- ---------------------------------------------------------------------------------------
-- Result
-- ---------------------------------------------------------------------------------------
select tests.logout();
select name as "FAILED", detail from tests.results where not ok order by n;
select count(*) as checks, count(*) filter (where not ok) as failed from tests.results;
do $$
declare failed int;
begin
  select count(*) into failed from tests.results where not ok;
  if failed > 0 then raise exception '% SQL check(s) failed', failed; end if;
end $$;

rollback;
