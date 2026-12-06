-- TÉCAP 0021 — QR admin tools: regenerate a code, and list a venue's codes with their counts.
--
-- Written locally and NOT applied to any remote project. Apply after 0020 (see verify.md).
-- Additive: two admin-only functions, no table or column change.
--
-- A printed code can be lost, copied or worn out. Regenerating revokes it and issues a new one
-- for the same venue and support in one step. Nothing is deleted: the old link keeps its scans
-- and sign-ups, and the venue's totals (which add up every link) do not move.

create or replace function public.admin_regenerate_qr_link(p_link uuid)
returns text language plpgsql security definer set search_path = public as $$
declare prev public.qr_links%rowtype; new_code text;
begin
  if auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  select * into prev from public.qr_links where id = p_link for update;
  if not found then raise exception 'unknown qr link' using errcode = '22023'; end if;
  update public.qr_links
    set is_active = false, revoked_at = coalesce(revoked_at, now())
    where id = p_link;
  insert into public.qr_links (venue_id, support) values (prev.venue_id, prev.support)
    returning code into new_code;
  return new_code;
end;
$$;

-- Every code of one venue (or of all venues), newest first, with counts only.
create or replace function public.admin_qr_links(p_venue uuid default null)
returns table (id uuid, venue_id uuid, venue_name text, code text, support public.qr_support,
               is_active boolean, revoked_at timestamptz, created_at timestamptz,
               scans bigint, registrations bigint, validated bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
    select q.id, q.venue_id, v.name, q.code, q.support, q.is_active, q.revoked_at, q.created_at,
           (select count(*) from public.qr_scans s where s.qr_link_id = q.id),
           (select count(*) from public.preinscriptions p where p.qr_link_id = q.id),
           (select count(p.email_validated_at) from public.preinscriptions p
            where p.qr_link_id = q.id)
    from public.qr_links q
    join public.venues v on v.id = q.venue_id
    where p_venue is null or q.venue_id = p_venue
    order by q.created_at desc, q.id;
end;
$$;

revoke all on function public.admin_regenerate_qr_link(uuid) from public, anon;
revoke all on function public.admin_qr_links(uuid) from public, anon;
grant execute on function public.admin_regenerate_qr_link(uuid) to authenticated;
grant execute on function public.admin_qr_links(uuid) to authenticated;
