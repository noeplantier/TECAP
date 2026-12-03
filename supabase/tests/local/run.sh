#!/usr/bin/env bash
# Builds a throwaway local PostgreSQL cluster, applies the stubs and every migration in
# order, then runs the SQL tests. Nothing here talks to a Supabase project or the network:
# the cluster listens on a private unix socket in a temp directory and is deleted at the end.
#
#   supabase/tests/local/run.sh            # apply migrations + run tests
#   KEEP=1 supabase/tests/local/run.sh     # keep the temp cluster for inspection
#   PG_BIN=/path/to/postgres/bin supabase/tests/local/run.sh
set -euo pipefail

# macOS: the postmaster refuses to start without a valid locale in the environment.
if [ -z "${LC_ALL:-}" ]; then
  if locale -a 2>/dev/null | grep -qi '^en_US\.utf-\?8$'; then LC_ALL=en_US.UTF-8; else LC_ALL=C.UTF-8; fi
fi
export LC_ALL
export LANG="${LANG:-$LC_ALL}"

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SUPABASE_DIR="$(cd "$HERE/../.." && pwd)"
PG_BIN="${PG_BIN:-}"
if [ -z "$PG_BIN" ]; then
  for candidate in /opt/homebrew/opt/postgresql@16/bin /opt/homebrew/opt/postgresql@15/bin /usr/lib/postgresql/16/bin /usr/lib/postgresql/15/bin; do
    [ -x "$candidate/initdb" ] && PG_BIN="$candidate" && break
  done
fi
if [ -z "$PG_BIN" ]; then
  # Debian/Ubuntu keep versioned binaries off PATH; take the newest installed one.
  for candidate in $(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -rV); do
    [ -x "$candidate/initdb" ] && PG_BIN="$candidate" && break
  done
fi
if [ -z "$PG_BIN" ] && command -v initdb >/dev/null 2>&1; then PG_BIN="$(dirname "$(command -v initdb)")"; fi
[ -n "$PG_BIN" ] || { echo "PostgreSQL binaries not found. Set PG_BIN." >&2; exit 2; }

DATA="$(mktemp -d "${TMPDIR:-/tmp}/tecap-pg.XXXXXX")"
cleanup() {
  "$PG_BIN/pg_ctl" -D "$DATA/db" stop -m immediate >/dev/null 2>&1 || true
  [ "${KEEP:-0}" = "1" ] || rm -rf "$DATA"
}
trap cleanup EXIT

"$PG_BIN/initdb" -D "$DATA/db" -U postgres --auth=trust --no-locale -E UTF8 >/dev/null
"$PG_BIN/pg_ctl" -D "$DATA/db" -o "-c listen_addresses='' -c unix_socket_directories=$DATA -c fsync=off" \
  -l "$DATA/server.log" start -w >/dev/null
export PGOPTIONS="-c client_min_messages=warning"
PSQL=("$PG_BIN/psql" -h "$DATA" -U postgres -d postgres -X -q -v ON_ERROR_STOP=1)

"${PSQL[@]}" -f "$HERE/stubs.sql"
for migration in "$SUPABASE_DIR"/migrations/*.sql; do
  # MAX_MIGRATION=0011 stops before 0012: shows what the newest migration fixes.
  if [ -n "${MAX_MIGRATION:-}" ] && [[ "$(basename "$migration")" > "${MAX_MIGRATION}_zzz" ]]; then continue; fi
  echo "apply $(basename "$migration")"
  "${PSQL[@]}" -f "$migration" >/dev/null
done
echo "run tests"
for test in "$HERE"/*.test.sql; do
  echo "== $(basename "$test")"
  "${PSQL[@]}" -f "$test"
done
echo "OK: all migrations applied and all SQL tests passed."
# An `if`, not `&&`: as the last command, a false test would make the whole script exit 1.
if [ "${KEEP:-0}" = "1" ]; then
  echo "Cluster kept at $DATA (socket dir). Stop it with: $PG_BIN/pg_ctl -D $DATA/db stop"
fi
