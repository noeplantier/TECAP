-- TÉCAP 0020 — field acquisition: a QR code per venue, anonymous scan counts and
-- pre-registrations with separate consents and e-mail confirmation.
--
-- Written locally and NOT applied to any remote project. Apply after 0019 (see verify.md).
-- Additive. The existing `venues` and `preinscriptions` tables are extended, not duplicated.
--
-- Privacy
--   * A scan stores a salted hash and a coarse device family. Never an IP address, never a
--     name. The salt changes every day and old salts are deleted: a hash cannot be reversed,
--     nor linked from one day to another.
--   * Partners and users never read a pre-registration. Partners only get counts, for their
--     own venues.
--   * Each consent is a separate timestamp; absent means refused.
--   * A pre-registration counts as validated only once its e-mail address is confirmed.

-- ---------------------------------------------------------------------------------------
-- 1. Venues: a public slug, and what only TÉCAP and the venue may see
-- ---------------------------------------------------------------------------------------
create or replace function public.slugify(p_value text)
returns text language sql immutable set search_path = public as $$
  select coalesce(nullif(btrim(regexp_replace(
    -- Capital accents first: lower() leaves them alone under the C locale.
    translate(lower(translate(p_value, 'ÀÂÄÉÈÊËÎÏÔÖÙÛÜŸÇÑŒÆ', 'AAAEEEEIIOOUUUYCNOA')),
      'àâäéèêëîïôöùûüÿçñœæ’''', 'aaaeeeeiioouuuycnoa  '),
    '[^a-z0-9]+', '-', 'g'), '-'), ''), 'lieu')
$$;

alter table public.venues add column if not exists slug text;

create or replace function public.set_venue_slug()
returns trigger language plpgsql security definer set search_path = public as $$
declare base text; candidate text; n int := 1;
begin
  -- A slug is fixed once set: printed material may carry it.
  if tg_op = 'UPDATE' and old.slug is not null then new.slug := old.slug; return new; end if;
  base := public.slugify(coalesce(new.slug, new.name));
  candidate := base;
  while exists (select 1 from public.venues v where v.slug = candidate and v.id <> new.id) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  new.slug := candidate;
  return new;
end;
$$;
revoke all on function public.set_venue_slug() from public, anon, authenticated;
drop trigger if exists venues_set_slug on public.venues;
create trigger venues_set_slug before insert or update on public.venues
  for each row execute function public.set_venue_slug();
-- Existing venues get their slug through the trigger.
update public.venues set slug = null where slug is null;
create unique index if not exists venues_slug_uq on public.venues (slug);

do $$ begin
  create type public.partnership_status as enum ('prospect', 'active', 'paused');
exception when duplicate_object then null; end $$;

-- `venues` is readable by users once published, so contact details live apart.
create table if not exists public.venue_private (
  venue_id uuid primary key references public.venues(id) on delete cascade,
  status public.partnership_status not null default 'prospect',
  contact_name text not null default '' check (char_length(contact_name) <= 80),
  contact_email text not null default '' check (char_length(contact_email) <= 160),
  contact_phone text not null default '' check (char_length(contact_phone) <= 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.venue_private enable row level security;
drop policy if exists venue_private_admin on public.venue_private;
create policy venue_private_admin on public.venue_private for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());
drop policy if exists venue_private_member_read on public.venue_private;
create policy venue_private_member_read on public.venue_private for select to authenticated
  using (public.is_venue_member(venue_id));

-- ---------------------------------------------------------------------------------------
-- 2. QR links and anonymous scans
-- ---------------------------------------------------------------------------------------
do $$ begin
  create type public.qr_support as enum ('coaster', 'stand', 'poster', 'table', 'plaque', 'sticker');
exception when duplicate_object then null; end $$;

create table if not exists public.qr_links (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues(id) on delete restrict,
  -- 48 random bits: the short code printed on the support.
  code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)
    check (code ~ '^[0-9a-f]{12}$'),
  support public.qr_support not null,
  is_active boolean not null default true,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists qr_links_venue_idx on public.qr_links (venue_id);
alter table public.qr_links enable row level security;
drop policy if exists qr_links_read on public.qr_links;
create policy qr_links_read on public.qr_links for select to authenticated
  using (public.is_platform_admin() or public.is_venue_member(venue_id));
-- Created and revoked through the admin functions only; never deleted, so counts stay.
revoke insert, update, delete on public.qr_links from anon, authenticated;

create table if not exists public.qr_scans (
  id bigint generated always as identity primary key,
  qr_link_id uuid not null references public.qr_links(id) on delete restrict,
  scanned_at timestamptz not null default now(),
  fingerprint text not null,
  network text not null,
  device text not null check (device in ('ios', 'android', 'desktop', 'other'))
);
create index if not exists qr_scans_link_time_idx on public.qr_scans (qr_link_id, scanned_at);
create index if not exists qr_scans_fingerprint_idx on public.qr_scans (fingerprint, scanned_at);
create index if not exists qr_scans_network_idx on public.qr_scans (network, scanned_at);

create table if not exists public.scan_salts (
  day date primary key,
  salt text not null
);

create table if not exists public.registration_attempts (
  id bigint generated always as identity primary key,
  fingerprint text not null,
  network text not null,
  attempted_at timestamptz not null default now()
);
create index if not exists registration_attempts_idx
  on public.registration_attempts (fingerprint, attempted_at);
create index if not exists registration_attempts_network_idx
  on public.registration_attempts (network, attempted_at);

alter table public.qr_scans enable row level security;
alter table public.scan_salts enable row level security;
alter table public.registration_attempts enable row level security;
revoke all on public.qr_scans, public.scan_salts, public.registration_attempts
  from anon, authenticated;

-- A salted hash of today of whatever identifies the caller. Nothing is stored in clear.
create or replace function public.daily_hash(p_value text)
returns text language plpgsql security definer set search_path = public as $$
declare today_salt text;
begin
  insert into public.scan_salts (day, salt)
    values (current_date, gen_random_uuid()::text || gen_random_uuid()::text)
    on conflict (day) do nothing;
  delete from public.scan_salts where day < current_date - 1;
  select salt into today_salt from public.scan_salts where day = current_date;
  return encode(sha256(convert_to(today_salt || '|' || p_value, 'UTF8')), 'hex');
end;
$$;
revoke all on function public.daily_hash(text) from public, anon, authenticated;

-- The caller's network address as the platform reports it. `cf-connecting-ip` is set by the
-- edge and cannot be forged by the browser; `x-forwarded-for` is the fallback.
create or replace function public.request_network()
returns text language sql stable set search_path = public as $$
  select coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1), '')
  from (select nullif(current_setting('request.headers', true), '')::json as h) x
$$;

create or replace function public.request_agent()
returns text language sql stable set search_path = public as $$
  select coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'user-agent', '')
$$;

create or replace function public.request_device()
returns text language sql stable set search_path = public as $$
  select case
    when public.request_agent() ~* 'iphone|ipad|ipod' then 'ios'
    when public.request_agent() ~* 'android' then 'android'
    when public.request_agent() ~* 'windows|macintosh|linux|cros' then 'desktop'
    else 'other'
  end
$$;

-- Public: records a scan and says which venue the code belongs to. `p_visit` is a random value
-- kept for the browser tab only, so that two identical phones on the venue's Wi-Fi count as two.
-- A reload does not count again for ten minutes; a device counts at most 30 times an hour and a
-- whole network at most 300 times.
create or replace function public.record_qr_scan(p_code text, p_visit text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare link record; who text; net text;
begin
  select q.id, v.name as venue_name, v.city_slug, a.name as city_name
    into link
    from public.qr_links q
    join public.venues v on v.id = q.venue_id
    join public.launch_areas a on a.slug = v.city_slug
    left join public.venue_private p on p.venue_id = v.id
    where q.code = lower(btrim(coalesce(p_code, ''))) and q.is_active
      and coalesce(p.status, 'prospect') <> 'paused';
  if not found then return jsonb_build_object('valid', false); end if;

  net := public.daily_hash(public.request_network());
  who := public.daily_hash(public.request_network() || '|' || public.request_agent() || '|'
                           || left(coalesce(p_visit, ''), 64));
  if not exists (
       select 1 from public.qr_scans
       where qr_link_id = link.id and fingerprint = who
         and scanned_at > now() - interval '10 minutes')
     and (select count(*) from public.qr_scans
          where fingerprint = who and scanned_at > now() - interval '1 hour') < 30
     and (select count(*) from public.qr_scans
          where network = net and scanned_at > now() - interval '1 hour') < 300 then
    insert into public.qr_scans (qr_link_id, fingerprint, network, device)
      values (link.id, who, net, public.request_device());
  end if;
  return jsonb_build_object(
    'valid', true, 'venueName', link.venue_name,
    'citySlug', link.city_slug, 'cityName', link.city_name);
end;
$$;
revoke all on function public.record_qr_scan(text, text) from public;
grant execute on function public.record_qr_scan(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------
-- 3. Pre-registrations
-- ---------------------------------------------------------------------------------------
alter table public.preinscriptions
  add column if not exists venue_id uuid references public.venues(id) on delete set null,
  add column if not exists qr_link_id uuid references public.qr_links(id) on delete set null,
  add column if not exists phone_normalized text,
  add column if not exists email_validated_at timestamptz,
  add column if not exists confirm_token_hash text,
  add column if not exists confirm_token_expires_at timestamptz,
  add column if not exists consent_terms_at timestamptz,
  add column if not exists consent_launch_at timestamptz,
  add column if not exists consent_sms_at timestamptz,
  add column if not exists consent_partners_at timestamptz,
  add column if not exists anonymized_at timestamptz;
create unique index if not exists preinscriptions_phone_uq
  on public.preinscriptions (phone_normalized) where phone_normalized is not null;
create index if not exists preinscriptions_venue_idx
  on public.preinscriptions (venue_id, created_at);
revoke all on public.preinscriptions from anon, authenticated;

-- French numbers written locally become +33…; null when empty, error when unusable.
create or replace function public.normalize_phone(p_value text)
returns text language plpgsql immutable set search_path = public as $$
declare digits text; plus boolean;
begin
  if btrim(coalesce(p_value, '')) = '' then return null; end if;
  if p_value !~ '^[0-9+().\s-]+$' then
    raise exception 'invalid phone' using errcode = '22023';
  end if;
  plus := btrim(p_value) like '+%';
  digits := regexp_replace(p_value, '[^0-9]', '', 'g');
  if not plus and digits like '00%' then plus := true; digits := substr(digits, 3); end if;
  if not plus and length(digits) = 10 and digits like '0%' then digits := '33' || substr(digits, 2); end if;
  -- "+33 (0)6 …" keeps a stray zero.
  if digits like '330%' and length(digits) = 12 then digits := '33' || substr(digits, 4); end if;
  if length(digits) not between 8 and 15 then
    raise exception 'invalid phone' using errcode = '22023';
  end if;
  return '+' || digits;
end;
$$;

-- Public sign-up. Answers 'created' or 'already_registered', never anything about the person
-- already there; the first source is kept, so a rescan cannot create or move a sign-up.
create or replace function public.register_preregistration(
  p_first_name text,
  p_age smallint,
  p_email text,
  p_city_slug text,
  p_consent_terms boolean,
  p_consent_launch boolean default false,
  p_consent_sms boolean default false,
  p_consent_partners boolean default false,
  p_phone text default null,
  p_code text default null,
  p_website text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  area public.launch_areas%rowtype;
  mail text := lower(btrim(coalesce(p_email, '')));
  phone_e164 text;
  who text;
  net text;
  link record;
begin
  -- Honeypot: people never see this field. Robots get the same answer and nothing is stored.
  if btrim(coalesce(p_website, '')) <> '' then
    return jsonb_build_object('status', 'created');
  end if;

  -- Wide enough for a table of friends on the venue's Wi-Fi, narrow enough against a script.
  net := public.daily_hash(public.request_network());
  who := public.daily_hash(public.request_network() || '|' || public.request_agent());
  delete from public.registration_attempts where attempted_at < now() - interval '1 day';
  if (select count(*) from public.registration_attempts
      where fingerprint = who and attempted_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.registration_attempts
         where network = net and attempted_at > now() - interval '1 hour') >= 60 then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  if p_consent_terms is distinct from true then
    raise exception 'terms must be accepted' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_first_name, ''))) not between 1 and 40 then
    raise exception 'invalid first name' using errcode = '22023';
  end if;
  if p_age is null or p_age < 18 or p_age > 120 then
    raise exception 'adults only' using errcode = '22023';
  end if;
  if mail !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' or char_length(mail) > 160 then
    raise exception 'invalid email' using errcode = '22023';
  end if;
  select * into area from public.launch_areas where slug = p_city_slug;
  if not found then raise exception 'unknown zone' using errcode = '22023'; end if;
  phone_e164 := public.normalize_phone(p_phone);
  if p_consent_sms and phone_e164 is null then
    raise exception 'a phone number is required for text messages' using errcode = '22023';
  end if;

  insert into public.registration_attempts (fingerprint, network) values (who, net);

  if exists (select 1 from public.preinscriptions
             where email = mail::citext
                or (phone_e164 is not null and phone_normalized = phone_e164)) then
    return jsonb_build_object('status', 'already_registered');
  end if;

  -- The source is the venue of an active code; an unknown code just means no source.
  select q.id as link_id, q.venue_id into link
    from public.qr_links q
    where q.code = lower(btrim(coalesce(p_code, ''))) and q.is_active;

  begin
    insert into public.preinscriptions (
      first_name, age, email, phone, phone_normalized, city, source, venue_id, qr_link_id,
      consent_terms_at, consent_launch_at, consent_sms_at, consent_partners_at
    ) values (
      btrim(p_first_name), p_age, mail::citext, nullif(btrim(coalesce(p_phone, '')), ''),
      phone_e164, area.name, case when link.link_id is null then 'web' else 'qr' end,
      link.venue_id, link.link_id,
      now(),
      case when p_consent_launch then now() end,
      case when p_consent_sms then now() end,
      case when p_consent_partners then now() end
    );
  exception when unique_violation then
    return jsonb_build_object('status', 'already_registered');
  end;
  return jsonb_build_object('status', 'created');
end;
$$;
revoke all on function public.register_preregistration(
  text, smallint, text, text, boolean, boolean, boolean, boolean, text, text, text) from public;
grant execute on function public.register_preregistration(
  text, smallint, text, text, boolean, boolean, boolean, boolean, text, text, text)
  to anon, authenticated;

-- Server only: a one-time token to put in the confirmation e-mail. Only its hash is stored,
-- and it is never returned to a browser, which would defeat the confirmation.
create or replace function public.issue_confirmation_token(p_email text)
returns text language plpgsql security definer set search_path = public as $$
declare token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  update public.preinscriptions
    set confirm_token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex'),
        confirm_token_expires_at = now() + interval '7 days'
    where email = lower(btrim(p_email))::citext
      and email_validated_at is null and anonymized_at is null;
  if not found then return null; end if;
  return token;
end;
$$;
revoke all on function public.issue_confirmation_token(text) from public, anon, authenticated;
grant execute on function public.issue_confirmation_token(text) to service_role;

create or replace function public.confirm_preregistration(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare row_id uuid; expires timestamptz; city_name text;
begin
  select id, confirm_token_expires_at, city into row_id, expires, city_name
    from public.preinscriptions
    where confirm_token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
  if row_id is null then return jsonb_build_object('status', 'invalid'); end if;
  if expires < now() then return jsonb_build_object('status', 'expired'); end if;
  update public.preinscriptions
    set email_validated_at = now(), status = 'EMAIL_VALIDE',
        confirm_token_hash = null, confirm_token_expires_at = null
    where id = row_id;
  -- A zone opens once enough confirmed people wait for it.
  update public.launch_areas a set is_open = true
    where a.name = city_name and not a.is_open
      and (select count(*) from public.preinscriptions p
           where lower(p.city) = lower(a.name) and p.email_validated_at is not null)
          >= a.waitlist_threshold;
  return jsonb_build_object('status', 'confirmed');
end;
$$;
revoke all on function public.confirm_preregistration(text) from public;
grant execute on function public.confirm_preregistration(text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------
-- 4. The existing zone waitlist counts confirmed addresses only, and keeps the consent
-- ---------------------------------------------------------------------------------------
create or replace function public.get_zone_waitlist_status(p_city_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare area public.launch_areas%rowtype; confirmed bigint;
begin
  select * into area from public.launch_areas where slug = p_city_slug;
  if not found then raise exception 'unknown zone' using errcode = '22023'; end if;
  select count(*) into confirmed from public.preinscriptions
    where lower(city) = lower(area.name) and email_validated_at is not null;
  return jsonb_build_object(
    'citySlug', area.slug, 'cityName', area.name, 'count', confirmed,
    'threshold', area.waitlist_threshold,
    'cityOpen', area.is_open or confirmed >= area.waitlist_threshold);
end;
$$;

create or replace function public.join_zone_waitlist(
  p_city_slug text, p_first_name text, p_age smallint, p_email text, p_consent boolean
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  area public.launch_areas%rowtype;
  normalized_email text := lower(btrim(coalesce(p_email, '')));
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
  -- The consent of that form is to be contacted for the launch.
  insert into public.preinscriptions (first_name, age, email, city, source, consent_launch_at)
    values (btrim(p_first_name), p_age, normalized_email, area.name, 'mobile_waitlist', now())
    on conflict (email) do nothing;
  return public.get_zone_waitlist_status(p_city_slug);
end;
$$;

-- ---------------------------------------------------------------------------------------
-- 5. Admin actions and aggregated figures
-- ---------------------------------------------------------------------------------------
create or replace function public.admin_create_qr_link(p_venue uuid, p_support public.qr_support)
returns text language plpgsql security definer set search_path = public as $$
declare new_code text;
begin
  if auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  insert into public.qr_links (venue_id, support) values (p_venue, p_support)
    returning code into new_code;
  return new_code;
end;
$$;

-- A revoked code stops working; its past scans and sign-ups stay counted.
create or replace function public.admin_revoke_qr_link(p_link uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  update public.qr_links set is_active = false, revoked_at = coalesce(revoked_at, now())
    where id = p_link;
end;
$$;

-- Removal on request: the personal data goes, the anonymous count stays.
create or replace function public.admin_anonymize_preregistration(p_email text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  update public.preinscriptions
    set first_name = 'Supprimé', age = 18, email = ('deleted-' || id::text || '@invalid.invalid')::citext,
        phone = null, phone_normalized = null, referral_code = null,
        confirm_token_hash = null, confirm_token_expires_at = null,
        consent_launch_at = null, consent_sms_at = null, consent_partners_at = null,
        anonymized_at = now()
    where email = lower(btrim(p_email))::citext and anonymized_at is null;
  return found;
end;
$$;

-- Per venue, for a period: scans, sign-ups, confirmed, and confirmed per scan. Counts only.
create or replace function public.venue_figures(p_from timestamptz, p_to timestamptz)
returns table (venue_id uuid, venue_name text, city_slug text, scans bigint,
               registrations bigint, validated bigint, conversion numeric)
language sql stable security definer set search_path = public as $$
  select v.id, v.name, v.city_slug, s.total, r.total, r.confirmed,
         case when s.total = 0 then null else round(r.confirmed::numeric / s.total, 4) end
  from public.venues v
  cross join lateral (
    select count(*) as total from public.qr_scans sc
    join public.qr_links q on q.id = sc.qr_link_id
    where q.venue_id = v.id
      and (p_from is null or sc.scanned_at >= p_from)
      and (p_to is null or sc.scanned_at < p_to)) s
  cross join lateral (
    select count(*) as total, count(p.email_validated_at) as confirmed
    from public.preinscriptions p
    where p.venue_id = v.id
      and (p_from is null or p.created_at >= p_from)
      and (p_to is null or p.created_at < p_to)) r
$$;
revoke all on function public.venue_figures(timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.admin_venue_ranking(
  p_from timestamptz default null, p_to timestamptz default null, p_city_slug text default null
) returns table (venue_id uuid, venue_name text, city_slug text, scans bigint,
                 registrations bigint, validated bigint, conversion numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
    select * from public.venue_figures(p_from, p_to) f
    where p_city_slug is null or f.city_slug = p_city_slug
    order by f.validated desc, f.registrations desc, f.scans desc, f.venue_name;
end;
$$;

-- Everything, including sign-ups that came without a QR code.
create or replace function public.admin_global_counter()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'scans', (select count(*) from public.qr_scans),
    'registrations', (select count(*) from public.preinscriptions),
    'validated', (select count(*) from public.preinscriptions where email_validated_at is not null),
    'byCity', coalesce((
      select jsonb_agg(jsonb_build_object('city', city, 'registrations', total, 'validated', confirmed)
                       order by confirmed desc, total desc, city)
      from (select city, count(*) as total, count(email_validated_at) as confirmed
            from public.preinscriptions group by city) c), '[]'::jsonb));
end;
$$;

create or replace function public.get_my_venue_stats(
  p_from timestamptz default null, p_to timestamptz default null
) returns table (venue_id uuid, venue_name text, city_slug text, scans bigint,
                 registrations bigint, validated bigint, conversion numeric)
language sql stable security definer set search_path = public as $$
  select * from public.venue_figures(p_from, p_to) f where public.is_venue_member(f.venue_id)
$$;

revoke all on function public.admin_create_qr_link(uuid, public.qr_support) from public, anon;
revoke all on function public.admin_revoke_qr_link(uuid) from public, anon;
revoke all on function public.admin_anonymize_preregistration(text) from public, anon;
revoke all on function public.admin_venue_ranking(timestamptz, timestamptz, text) from public, anon;
revoke all on function public.admin_global_counter() from public, anon;
revoke all on function public.get_my_venue_stats(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_create_qr_link(uuid, public.qr_support) to authenticated;
grant execute on function public.admin_revoke_qr_link(uuid) to authenticated;
grant execute on function public.admin_anonymize_preregistration(text) to authenticated;
grant execute on function public.admin_venue_ranking(timestamptz, timestamptz, text) to authenticated;
grant execute on function public.admin_global_counter() to authenticated;
grant execute on function public.get_my_venue_stats(timestamptz, timestamptz) to authenticated;
