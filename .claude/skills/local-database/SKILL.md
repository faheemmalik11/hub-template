---
name: local-database
description: How to bring this schema up locally and test against it, with no cloud project and no client data. Load this before applying migrations, rebuilding the schema, dumping or diffing it, or running the app against a database. Not needed just to look at screens — see the map skill's "Running it" section for VITE_SEED mode, which needs no database at all. Covers the Supabase CLI stack, the project-id quirk, the pipeline's half of the schema, the known from-scratch failures, and the dump-and-diff loop.
---

# Testing the database locally

Everything here runs on your machine, costs nothing and touches no client. There is no reason to
test schema work against a live project.

**Only needed for schema work, or for testing against real data/RLS/permissions.** To just look at
screens with no database at all, `VITE_SEED=1 npm run dev` is the whole story — see the **map**
skill's "Running it" section and `src/seed/README.md`.

Requires Docker running, plus the `supabase` CLI, `psql` and `pg_dump`.

## Bring the stack up

```bash
SUPABASE_PROJECT_ID=hub_template supabase start
```

**The env var is not optional.** `supabase/config.toml` reads `project_id = "env(SUPABASE_PROJECT_ID)"`,
and without it the CLI names its containers after the literal string, then cannot find them again.
The symptom is `No such container: supabase_db_env_SUPABASE_PROJECT_ID_`.

It prints the local URLs and keys. They are the standard demo keys, identical on every machine, and
they are not secrets. The database is `postgresql://postgres:postgres@127.0.0.1:54322/postgres`.

**Port already taken by another project's own Supabase stack** (`docker ps` shows
`supabase_db_<other-project>`): don't stop someone else's running stack. Add a temporary `[api]`/
`[db]`/`[studio]`/`[inbucket]`/`[analytics]` port block to `supabase/config.toml` instead, well
clear of the default range (e.g. 65321+), then revert it with `git checkout -- supabase/config.toml`
once done — check `git diff` shows it gone, since a concurrent session can leave it staged.

## The schema lives in `supabase/schema/*.sql`, one baseline migration is generated from it

`supabase/migrations/00000000000000_schema.sql` is not hand-written: `node
scripts/codebase/build-baseline.mjs` concatenates the numbered files in `supabase/schema/` into it.
Edit the numbered files, not the migration, then regenerate the baseline before testing.

`supabase start` applies `supabase/migrations/` automatically and **tears the whole stack down on the
first error**, which leaves nothing to inspect. To see exactly which file breaks, take the baseline
out of the CLI's path and apply the numbered files one at a time instead:

```bash
node scripts/codebase/build-baseline.mjs   # regenerate after any schema/*.sql change
mv supabase/migrations supabase/_migrations_hold && mkdir supabase/migrations
SUPABASE_PROJECT_ID=hub_template supabase start

DB="postgresql://postgres:postgres@127.0.0.1:54322/postgres"
for f in $(ls supabase/schema/*.sql | sort); do
  psql "$DB" -v ON_ERROR_STOP=1 -q -f "$f" || echo "FAILED $f"
done
```

Put `supabase/migrations` back when done: `rm -rf supabase/migrations && mv supabase/_migrations_hold
supabase/migrations`.

## The schema has two owners

The Hub's own schema creates the app's tables. The **pipeline** creates the ingestion tables, from
`schema/*.sql` in the `book-keeping` repository, and the Hub's later migrations assume they are
there. A local database is only complete once both have been applied, the pipeline's after the
Hub's.

## Known from-scratch failures, as of 12.11.2026

Running all 42 files in `supabase/schema/` into an empty database applies clean, zero failures,
confirmed by actually running the loop above. Two real ordering bugs existed in this set until
12.11.2026 and are now fixed, kept here as the shape a future one will take:

- `0010_access.sql` enabled RLS on `crm_webhook_events` in a loop that ran before
  `0031_crm_webhook_events.sql` created the table — the whole file was wrapped in one transaction, so
  the table-creation failure rolled back every other table's policy in that same loop too, not just
  the one that doesn't exist yet. Fixed by moving that table's policies into `0031` itself, after the
  table, the same way `0024_payment_files.sql` already handles its own newer tables.
- A table created after `0010_access.sql` runs can't rely on `0010`'s generic per-area RLS loop at
  all, for the reason above. Each such file writes its own policies directly, same pattern as
  `0024_payment_files.sql`'s own `do $$ ... $$` block.

**`supabase/migrations/*.sql` replayed in filename order, found 04.12.2026, still unfixed**: `supabase
start` with the real `supabase/migrations/` folder in place (not swapped out) fails partway through
with `insert or update on table "permissions" violates foreign key constraint
"permissions_parent_key_fkey" ... Key (parent_key)=(page.outgoing_invoices) is not present`.
`20261113124500_lexoffice_invoice_file_fetch_flag.sql` inserts a permission whose `parent_key` is
`page.outgoing_invoices`, but that permission is only created four days later by
`20261117150000_outgoing_invoices_upload_switch.sql` — a genuine ordering bug between two already-committed,
timestamp-named migration files, not something to fix by casually renaming either (their timestamps are
what a live project's `supabase_migrations.schema_migrations` table tracks). The workaround below
(`supabase/schema/*.sql` in numbered order, not `supabase/migrations/*.sql` in timestamp order) sidesteps
it entirely, since the numbered files don't have this ordering problem. This is a real latent bug worth
fixing properly on `dev` at some point (reorder the two migrations' timestamps, or have the first file
also define the permission it parents to) — it is not client-specific and not urgent, since nothing
applies raw `migrations/*.sql` from scratch except a from-scratch local test stack.

Only the **pipeline's own schema** (`book-keeping` repo, applied after the Hub's) has not been
re-verified against this baseline — treat anything about it below as unconfirmed until re-checked.

Applying the pipeline's schema afterwards used to hit one collision worth knowing, file names from
before the `supabase/schema/` reorganization: the pipeline's own `processing_log` creation failed
because the Hub's own (`supabase/schema/0005_sources.sql` today) already created `processing_log`
without the pipeline's `run_id` column, so its own `create table if not exists` silently skipped its
newer definition. Not re-verified against the pipeline's current schema since the reorganization —
check this collision is still real, not assume it from this note.

## Dump and diff, which is how a schema change is proved

```bash
pg_dump --schema-only --no-owner --no-privileges "$DB" > /tmp/before.sql
pg_dump --schema-only --no-owner --no-privileges "$DB2" > /tmp/after.sql
diff -u /tmp/before.sql /tmp/after.sql
```

An empty diff is the only proof that a rebuilt schema matches the one clients already run. Reading
the migrations is not proof: the English rename alone rewrote 35 function bodies and 11 views, so
the files no longer describe the result.

`src/lib/data/tables.ts` is the second check. Every name in it must exist in the database, and
nothing the app reads may be missing.

## Running the app against it

Never put a local URL into the committed `.env` — that file points a checkout at a client's live
project, and swapping it even temporarily risks forgetting to revert it before the next real session.
Use a separate `.env.local` instead; it is already covered by `.gitignore`'s `.env.*` line and Vite
loads it automatically, layered over `.env`. See **Fast path**, below, for the exact file.

A schema with no data in it still shows a blank nav: apply `supabase/catalogue.sql` (the permission
catalogue, mandatory, otherwise no page resolves), then `supabase/seed-local.sql` (sample data and the
two local login accounts, `owner@example.com` and `clerk@example.com` — also create them in auth via
the local stack's admin API or Studio, the SQL file alone doesn't).

Every page's visibility is gated by `feature_settings` rows, same as a real client's catalogue (**new
behaviour ships off by default**, per the repo's own rule) — `supabase/seed-local.sql` only turns on a
small default set. A screen that looks completely absent (no sidebar entry, or a component that renders
nothing with no error) is very often just an unset feature flag or a role missing a permission grant,
not a bug — check `public.feature_settings` and `public.role_permissions` before assuming the feature
is broken. `public.current_permissions()` (a `security definer` SQL function, callable directly over
`psql` by setting `request.jwt.claims` first) is the single source of truth the frontend's `can()` /
`useFeature()` both read — if a capability key isn't in its output for a given email, the UI will never
show it, full stop:

```bash
psql "$DB" -t -c "select set_config('request.jwt.claims', '{\"email\":\"owner@example.com\"}', true); select * from public.current_permissions() where current_permissions ~ 'bonus';"
```

A permission that has role grants but still doesn't show up in `current_permissions()` is missing its
own `feature_settings` row (`live_features()` filters by that, independent of `role_permissions`) — see
`public.permissions.parent_key` to find which `feature_settings.feature_key` to insert.

## Fast path: full local Hub, logged in, in under a minute

Everything below in one pass — empty DB, schema, catalogue, seed, login, a running dev server. Port
numbers are the 65321+ example range from above; swap them if already taken. Run from the worktree
you're testing (`cd` there first); nothing here touches the committed `.env`.

```bash
# 1. temporary port block, well clear of another session's own stack (see "Port already taken" above)
#    — add [api]/[db]/[studio]/[inbucket]/[analytics] port lines to supabase/config.toml by hand,
#    or skip this if nothing else is using the default range.

# 2. empty database — swap out supabase/migrations, see "Known from-scratch failures" above for why
#    this path (supabase/schema/*.sql, numbered order) and not supabase/migrations/*.sql directly.
mv supabase/migrations supabase/_migrations_hold_testing && mkdir supabase/migrations
SUPABASE_PROJECT_ID=hub_template_test supabase start

DB="postgresql://postgres:postgres@127.0.0.1:65322/postgres"
for f in $(ls supabase/schema/*.sql | sort); do
  psql "$DB" -v ON_ERROR_STOP=1 -q -f "$f" || { echo "FAILED $f"; break; }
done

# 3. catalogue + sample data
psql "$DB" -v ON_ERROR_STOP=1 -q -f supabase/catalogue.sql
psql "$DB" -v ON_ERROR_STOP=1 -q -f supabase/seed-local.sql

# 4. auth users — seed-local.sql only creates the public.app_users rows, not the auth.users rows,
#    and the two are linked by app_users.auth_user_id, NOT app_users.id.
SERVICE_KEY="<SERVICE_ROLE_KEY from the supabase start output, or `supabase status -o env`>"
API="http://127.0.0.1:65321"
for email in owner@example.com clerk@example.com; do
  resp=$(curl -s -X POST "$API/auth/v1/admin/users" \
    -H "Authorization: Bearer $SERVICE_KEY" -H "apikey: $SERVICE_KEY" -H "Content-Type: application/json" \
    -d "{\"email\":\"$email\",\"password\":\"local-test-1234\",\"email_confirm\":true}")
  id=$(echo "$resp" | python3 -c "import json,sys; print(json.load(sys.stdin)['id'])")
  psql "$DB" -t -c "update public.app_users set auth_user_id = '$id' where email = '$email';"
done
# both accounts now log in with password local-test-1234

# 5. point the dev server at the local stack only, never the committed .env
cat > .env.local <<'EOF'
VITE_SUPABASE_URL=http://127.0.0.1:65321
VITE_SUPABASE_PUBLISHABLE_KEY=<ANON_KEY (or PUBLISHABLE_KEY) from the supabase start output>
EOF

nohup npx vite dev --port 3041 > /tmp/vite-local-test.log 2>&1 &
disown
sleep 3 && curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3041/   # expect 200
```

`owner@example.com` is seeded as `admin`, `clerk@example.com` as `assistant` — use whichever role the
thing under test needs. `ANON_KEY`/`PUBLISHABLE_KEY` and `SERVICE_ROLE_KEY` are the standard local demo
keys (identical on every machine) printed by `supabase start`, or recoverable later with
`SUPABASE_PROJECT_ID=hub_template_test supabase status -o env`.

**The vite dev server can die silently** if the shell session that launched it ends (a session restart,
a closed terminal) — `nohup`/`disown` make it survive a normal backgrounding, but not that. If a page
that was working now gets connection-refused, check `pgrep -fa "vite dev --port <port>"` before assuming
anything about the app itself broke, and just restart it (step 5's last two lines) if the process is
gone — the database underneath is unaffected either way.

## Tearing down

Reverse every step from the fast path above, in order, and check each one actually landed — a half-torn-down setup is how a later session accidentally points a dev server at stale or half-migrated local data:

```bash
pkill -f "vite dev --port 3041"      # or whichever port; confirm with pgrep first if unsure what else matches
rm -f .env.local
SUPABASE_PROJECT_ID=hub_template_test supabase stop --no-backup   # discards all local container data
rm -rf supabase/migrations && mv supabase/_migrations_hold_testing supabase/migrations
git checkout -- supabase/config.toml   # drops the temporary port block
git status --short                     # must be empty — anything left here is a real, unintended change
```

**Never regenerate the baseline as part of teardown or setup.** `node scripts/codebase/build-baseline.mjs`
looks like the "proper" way to rebuild `supabase/migrations/00000000000000_schema.sql`, but as of this
writing it silently drops `public.accessible_company_ids()` and reverts the `(select
public.is_admin())`-style RLS performance wrapping from commit `c67ac6b` back to the unwrapped form —
real, committed, load-bearing SQL that was written directly into the baseline file rather than into a
numbered `supabase/schema/*.sql` source, so the generator has no way to know about it. If a regeneration
happens by accident (it's an easy habit from before this was known), `git checkout -- supabase/migrations/
00000000000000_schema.sql` before committing anything — `git diff` on that file is the way to catch it:
a legitimate change here from a `supabase/schema/*.sql` edit is almost always an addition near the end
of the file, never a sweep of `(select ...)` removals throughout.
