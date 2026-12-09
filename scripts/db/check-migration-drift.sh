#!/usr/bin/env bash
# Fails loudly when the linked project's live migration state does not match this repo's own
# supabase/migrations/ folder.
#
# WHY THIS EXISTS. Found three separate times on one client's engagement in one week: a migration
# tracked as "applied" whose DDL never actually ran (D-014, D-015, D-016), and production sitting
# eleven migrations ahead of what had been committed. Both failure modes mean the same thing --
# what is actually running cannot be reconstructed from the repository -- and neither one is
# visible without running `supabase migration list` and reading the two columns by eye.
#
# READ ONLY. Runs `supabase migration list`, nothing else. Exits non-zero on any drift so it can
# sit in a pre-flight check before a go-live or a hand-off, not just be read when remembered.
#
#   ./scripts/db/check-migration-drift.sh

set -euo pipefail
cd "$(dirname "$0")/../.."

if ! command -v supabase >/dev/null; then
  echo "the supabase CLI is not on PATH." >&2
  exit 1
fi

# The CLI prints its own update-notice lines to the same stream as the JSON, after it -- take
# only the line that actually looks like the JSON payload.
RAW="$(supabase migration list --linked --output-format json 2>&1 | grep -m 1 '^{')" || {
  echo "could not read migration state from the linked project." >&2
  exit 1
}

if [ -z "$RAW" ]; then
  echo "supabase migration list produced no JSON line to check." >&2
  exit 1
fi

python3 - "$RAW" <<'PY'
import json
import sys

raw = sys.argv[1]
try:
    data = json.loads(raw)
except json.JSONDecodeError:
    print(raw, file=sys.stderr)
    print("could not parse `supabase migration list` output as JSON.", file=sys.stderr)
    sys.exit(1)

migrations = data.get("migrations", data if isinstance(data, list) else [])
drifted = [m for m in migrations if m.get("local") != m.get("remote")]

if not drifted:
    print(f"no drift: {len(migrations)} migrations, local matches remote on every one.")
    sys.exit(0)

print(f"DRIFT: {len(drifted)} of {len(migrations)} migrations disagree between local and remote.")
for m in drifted:
    local = m.get("local") or "(not in supabase/migrations/)"
    remote = m.get("remote") or "(never applied live)"
    print(f"  local={local}  remote={remote}  time={m.get('time', '?')}")
sys.exit(1)
PY
