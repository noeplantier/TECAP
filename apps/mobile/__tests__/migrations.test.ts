import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Static guards that run without a database. The behavioural checks live in
// supabase/tests/local/rls.test.sql (run with supabase/tests/local/run.sh).
const SUPABASE_DIR = join(__dirname, '..', '..', '..', 'supabase');
const MIGRATIONS_DIR = join(SUPABASE_DIR, 'migrations');
const files = readdirSync(MIGRATIONS_DIR)
  .filter((name) => name.endsWith('.sql'))
  .sort();
const sql = (name: string) => readFileSync(join(MIGRATIONS_DIR, name), 'utf8');

describe('migrations', () => {
  it('are numbered without gaps or duplicates', () => {
    const numbers = files.map((name) => Number(name.slice(0, 4)));
    expect(numbers).toEqual(numbers.map((_, index) => index + 1));
  });

  it('never drop tables or truncate data', () => {
    for (const name of files.slice(1)) {
      expect(sql(name)).not.toMatch(/\bdrop\s+table\b/i);
      expect(sql(name)).not.toMatch(/\btruncate\b/i);
    }
  });

  it('pin search_path on every SECURITY DEFINER function', () => {
    for (const name of files) {
      const definitions = sql(name)
        .split(/create\s+(?:or\s+replace\s+)?function/i)
        .slice(1);
      for (const definition of definitions) {
        const header = definition.split(/\bas\s+\$\$/i)[0] ?? '';
        if (/security\s+definer/i.test(header)) {
          expect({ file: name, pinned: /set\s+search_path/i.test(header) }).toEqual({
            file: name,
            pinned: true,
          });
        }
      }
    }
  });
});

describe('migration 0012', () => {
  const m = sql(files.find((name) => name.startsWith('0012'))!);

  it('keeps invitations, blocks and reports behind RPCs', () => {
    expect(m).toMatch(
      /revoke insert, update, delete on public\.catch_tonight_requests from authenticated/,
    );
    expect(m).toMatch(/revoke insert, update, delete on public\.blocks from authenticated/);
    expect(m).toMatch(/revoke insert, update, delete on public\.reports from authenticated/);
  });

  it('makes the old photo bucket private', () => {
    expect(m).toMatch(
      /update storage\.buckets set public = false where id = 'tecap-profile-photos'/,
    );
  });

  it('is never applied to a remote project by a script in the repo', () => {
    const verify = readFileSync(join(SUPABASE_DIR, 'verify.md'), 'utf8');
    expect(verify).toMatch(/0012_safety_invitations_private_photos\.sql/);
    expect(verify).toMatch(/NOT applied|not applied|jamais appliqu/i);
  });

  it('has an SQL test for every new RPC', () => {
    const tests = readFileSync(join(SUPABASE_DIR, 'tests', 'local', 'rls.test.sql'), 'utf8');
    for (const rpc of [
      'block_profile',
      'unblock_profile',
      'report_profile',
      'send_catch_request',
      'respond_to_catch_request',
      'list_catch_requests',
      'expire_catch_requests',
      'delete_own_account',
      'join_zone_waitlist',
      'get_zone_waitlist_status',
      'record_swipe',
    ]) {
      expect({ rpc, tested: tests.includes(rpc) }).toEqual({ rpc, tested: true });
    }
  });
});

describe('migration 0016 (TÉCAP PRO)', () => {
  const m = sql(files.find((name) => name.startsWith('0016'))!);

  it('takes the partner role out of the staff check', () => {
    const staff = m.slice(
      m.indexOf('function public.is_staff_or_admin'),
      m.indexOf('function public.is_platform_admin'),
    );
    expect(staff).toMatch(/role in \('admin', 'staff'\)/);
    expect(staff).not.toMatch(/partner/);
  });

  it("keeps plan, publication and spotlight out of a partner's hands", () => {
    expect(m).toMatch(/new\.plan := old\.plan/);
    expect(m).toMatch(/new\.is_published := old\.is_published/);
    expect(m).toMatch(/new\.is_promoted := old\.is_promoted/);
  });

  it('lets only admins attach a venue to a partner', () => {
    expect(m).toMatch(/revoke insert, update, delete on public\.venue_members from authenticated/);
    expect((m.match(/raise exception 'admin only'/g) ?? []).length).toBe(3);
  });

  it('returns no user data in the public feed', () => {
    const feed = m.slice(
      m.indexOf('function public.get_partner_feed'),
      m.indexOf('-- 6. Admin-only'),
    );
    expect(feed).not.toMatch(/profiles|user_id|first_name|latitude|longitude/);
    expect(feed).not.toMatch(/security definer/i);
  });

  it('stores no price', () => {
    expect(m).not.toMatch(/\bprice\b|\bamount\b|stripe/i);
  });
});

describe('migrations 0019-0020 (QR codes and pre-registration)', () => {
  const enumOnly = sql(files.find((name) => name.startsWith('0019'))!);
  const m = sql(files.find((name) => name.startsWith('0020'))!);
  const statements = (text: string) =>
    text
      .replace(/--.*$/gm, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);

  // PostgreSQL refuses to use an enum value in the transaction that adds it.
  it('adds the new status in its own migration', () => {
    expect(statements(enumOnly)).toEqual([
      "alter type public.lead_status add value if not exists 'EMAIL_VALIDE'",
    ]);
  });

  it('gives clients no access to scans, salts, attempts or pre-registrations', () => {
    expect(m).toMatch(
      /revoke all on public\.qr_scans, public\.scan_salts, public\.registration_attempts\s+from anon, authenticated/,
    );
    expect(m).toMatch(/revoke all on public\.preinscriptions from anon, authenticated/);
    expect(m).not.toMatch(/create policy \w+ on public\.(preinscriptions|qr_scans)/);
  });

  it('never stores an IP address or a raw agent string', () => {
    const scans = m.slice(m.indexOf('table if not exists public.qr_scans'));
    const columns = scans.slice(0, scans.indexOf(');'));
    expect(columns).not.toMatch(/\bip\b|ip_address|inet|user_agent|email|first_name/i);
  });

  it('hands the confirmation token to the server only', () => {
    expect(m).toMatch(
      /revoke all on function public\.issue_confirmation_token\(text\) from public, anon, authenticated/,
    );
    expect(m).toMatch(
      /grant execute on function public\.issue_confirmation_token\(text\) to service_role;/,
    );
  });

  it('opens only the scan, sign-up and confirmation functions to anonymous callers', () => {
    const open = [...m.matchAll(/grant execute on function public\.(\w+)\([^)]*\)\s+to anon/g)].map(
      (match) => match[1],
    );
    expect(open.sort()).toEqual([
      'confirm_preregistration',
      'record_qr_scan',
      'register_preregistration',
    ]);
  });

  it('is documented, and has an SQL test for every function', () => {
    const verify = readFileSync(join(SUPABASE_DIR, 'verify.md'), 'utf8');
    expect(verify).toMatch(/0019_lead_status_email_validated\.sql/);
    expect(verify).toMatch(/0020_partner_qr_preregistration\.sql/);
    const tests = readFileSync(join(SUPABASE_DIR, 'tests', 'local', 'rls.test.sql'), 'utf8');
    for (const rpc of [
      'record_qr_scan',
      'register_preregistration',
      'issue_confirmation_token',
      'confirm_preregistration',
      'admin_create_qr_link',
      'admin_revoke_qr_link',
      'admin_anonymize_preregistration',
      'admin_venue_ranking',
      'admin_global_counter',
      'get_my_venue_stats',
    ]) {
      expect({ rpc, tested: tests.includes(rpc) }).toEqual({ rpc, tested: true });
    }
  });

  it('adds no price or payment', () => {
    expect(m).not.toMatch(/\bprice\b|\bamount\b|stripe|subscription/i);
  });
});

describe('migration 0021 (QR admin tools)', () => {
  const m = sql(files.find((name) => name.startsWith('0021'))!);

  it('is admin only, and never open to anonymous callers', () => {
    expect((m.match(/raise exception 'admin only'/g) ?? []).length).toBe(2);
    expect(m).toMatch(
      /revoke all on function public\.admin_regenerate_qr_link\(uuid\) from public, anon/,
    );
    expect(m).toMatch(/revoke all on function public\.admin_qr_links\(uuid\) from public, anon/);
    expect(m).not.toMatch(/to anon/);
  });

  it('revokes and re-issues instead of deleting, so counts survive', () => {
    expect(m).not.toMatch(/\bdelete\b|\bdrop\b/i);
    expect(m).toMatch(/set is_active = false, revoked_at = coalesce\(revoked_at, now\(\)\)/);
  });

  it('is documented and tested', () => {
    expect(readFileSync(join(SUPABASE_DIR, 'verify.md'), 'utf8')).toMatch(
      /0021_qr_admin_tools\.sql/,
    );
    const tests = readFileSync(join(SUPABASE_DIR, 'tests', 'local', 'rls.test.sql'), 'utf8');
    expect(tests).toMatch(/admin_regenerate_qr_link/);
    expect(tests).toMatch(/admin_qr_links/);
  });
});

describe('migration 0022 (PRO v1 catalogue and interest)', () => {
  const m = sql(files.find((name) => name.startsWith('0022'))!);

  it('is additive: it drops nothing and never opens anything to anonymous callers', () => {
    expect(m).not.toMatch(/\bdrop (table|column|type|function)\b/i);
    expect(m).not.toMatch(/to anon/);
    expect(m).toMatch(
      /revoke all on function public\.set_event_interest\(uuid, text\) from public, anon/,
    );
    expect(m).toMatch(
      /revoke all on function public\.get_event_interest_summary\(uuid\) from public, anon/,
    );
  });

  it('writes interest only through the function, one state per user and event', () => {
    expect(m).toMatch(/revoke all on public\.event_interest from anon, authenticated/);
    expect(m).not.toMatch(/grant (insert|update|delete)[^;]*event_interest/i);
    expect(m).toMatch(/primary key \(user_id, event_id, kind\)/);
    expect(m).toMatch(/kind <> p_kind/);
  });

  it('keeps entitlements for TÉCAP and introduces no price or payment', () => {
    expect(m).toMatch(/new\.entitlements := old\.entitlements/);
    expect(m).not.toMatch(/\bprice\b|\bamount\b|stripe|subscription|invoice/i);
  });

  it('is documented and tested', () => {
    expect(readFileSync(join(SUPABASE_DIR, 'verify.md'), 'utf8')).toMatch(
      /0022_pro_v1_catalog\.sql/,
    );
    const tests = readFileSync(join(SUPABASE_DIR, 'tests', 'local', 'rls.test.sql'), 'utf8');
    expect(tests).toMatch(/set_event_interest/);
    expect(tests).toMatch(/get_event_interest_summary/);
    expect(tests).toMatch(/admin_set_member_role/);
  });
});

describe('migration 0023 (PRO v1 hardening)', () => {
  const m = sql(files.find((name) => name.startsWith('0023'))!);

  it('keeps every new function away from anonymous callers, and team functions admin only', () => {
    expect(m).not.toMatch(/to anon/);
    for (const name of ['admin_venue_members', 'admin_add_venue_member_by_email']) {
      expect(m).toMatch(new RegExp(`revoke all on function public\\.${name}\\(`));
    }
    expect(m.match(/is_platform_admin\(\)/g)!.length).toBeGreaterThanOrEqual(3);
  });

  it('limits interest changes in a table nobody reads directly', () => {
    expect(m).toMatch(/revoke all on public\.interest_throttle from anon, authenticated/);
    expect(m).toMatch(/PT429/);
  });

  it('is documented and tested', () => {
    expect(readFileSync(join(SUPABASE_DIR, 'verify.md'), 'utf8')).toMatch(
      /0023_pro_v1_hardening\.sql/,
    );
    const tests = readFileSync(join(SUPABASE_DIR, 'tests', 'local', 'rls.test.sql'), 'utf8');
    expect(tests).toMatch(/admin_add_venue_member_by_email/);
    expect(tests).toMatch(/PT429/);
  });
});
