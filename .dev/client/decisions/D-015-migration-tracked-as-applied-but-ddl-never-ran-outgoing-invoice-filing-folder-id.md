# D-015, 2026-12-07, Migration tracked as applied but its DDL never ran -- `outgoing_invoice_filing_folder_id`

Decision/incident record: a recurrence of [[D-014-referrer-turnover-schema-missing-from-production-after-deploy]],
same root cause, different migration. `supabase/migrations/20261207090000_outgoing_invoice_filing_folder.sql`
(`alter table public.companies add column if not exists outgoing_invoice_filing_folder_id text`)
showed as applied in `supabase migration list` (local version matched remote) and `supabase db
push --dry-run` reported "Remote database is up to date" -- but a direct query against production
(`GET /rest/v1/companies?select=outgoing_invoice_filing_folder_id`) returned `42703: column ...
does not exist`. Found while auditing stale `.dev/client/` tracking against Fabian's 7 Dec 19:42
message, which independently flagged the same gap from his own side.

Fix: `supabase migration repair --status reverted 20261207090000` to correct the tracking table,
then `supabase db push --include-all` (confirmed via `--dry-run` first that exactly this one
migration, nothing else, was swept in) to actually run the DDL. Confirmed live afterward: the
column exists, `null` for both companies as expected (not yet used by any feature).

Why this happened: not determined. The migration's own SQL is simple and idempotent
(`if not exists`), so this isn't a bad-migration problem -- the tracking table and the live schema
disagreed, the same shape as D-014. Two occurrences now on this project in a week is enough to
treat as a standing risk of this Supabase CLI version/workflow, not a one-off.

Standing rule, extending D-14's: **do not trust `supabase migration list` or `db push --dry-run`'s
"up to date" as proof a column/function actually exists on production.** For anything a live
feature depends on, verify with a direct query against the actual table/column/function, the same
way this gap and D-14's were both actually found. If a migration shows "applied" but a direct
check disagrees, `migration repair --status reverted` then `db push --include-all` is the known-safe
recovery, provided the migration's own SQL is idempotent (`if not exists`/`create or replace`) --
if it is not, write a fresh idempotent migration instead of repairing and re-running the original.
Source: found while reconciling `.dev/client/open-items/2026-12-03-build-the-filing-end-to-end-sharepoint-folder-structure.md` against production.
