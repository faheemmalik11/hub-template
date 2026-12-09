# D-016, 2026-12-09, Third occurrence: migration tracked as applied but its DDL never ran -- dropping `outgoing_invoice_filing_folder_id`

Decision/incident record: a third recurrence of [[D-014-referrer-turnover-schema-missing-from-production-after-deploy]]/[[D-015-migration-tracked-as-applied-but-ddl-never-ran-outgoing-invoice-filing-folder-id]],
same root cause, this time on the companion migration. D-015 fixed
`20261207090000_outgoing_invoice_filing_folder.sql` (the `add column`) not actually running despite
showing applied. Its very next migration, `20261207103000_outgoing_invoice_filing_target.sql`,
explicitly drops that same column (replacing it with `outgoing_invoice_filing_site_id` /
`_binding` / `_path`, a compound SharePoint reference instead of a single typed path -- see that
migration's own comment: "nothing has ever been written to the column being dropped... dropping it
loses no data"). `supabase migration list` showed both `20261207090000` and `20261207103000` as
applied (local matched remote for both), but a direct query against production
(`GET /rest/v1/companies?select=outgoing_invoice_filing_folder_id`) returned the column as still
present, `null`, two days after D-015's own fix confirmed it existed and three days after the drop
supposedly ran. Found 9 Dec 2026 while answering a direct question (why keep an unused column) --
not something D-015's own fix caught, since D-015 only re-verified the migration it was fixing, not
the one chronologically after it.

Fix: `supabase migration repair --status reverted 20261207103000`, then `supabase db push
--include-all`. Confirmed live afterward: `outgoing_invoice_filing_folder_id` now genuinely does
not exist (`42703`), and the real filing data on `outgoing_invoice_filing_site_id` / `_site_name` /
`_path` / `_binding` for the one real company is untouched.

Why this happened: still not determined, same as D-014/D-015 -- the migration's own SQL is
idempotent (`drop column if exists`), so this isn't a bad-migration problem. Three occurrences in
nine days, all on this one client's project, all involving columns on `companies`, is enough to
stop treating this as coincidental noise around one migration and start treating it as a property
of how this Supabase CLI version pushes migrations to this project specifically.

Standing rule, extending D-14/D-15's: **a migration fix is not verified until every migration that
touches the same column, including ones that ran chronologically after it, is independently
re-checked against the live table -- fixing one migration's "applied but didn't run" problem does
not prove the next one actually ran either.** Source: found while answering a direct question
about why `.dev/client/open-items/2026-12-03-build-the-filing-end-to-end-sharepoint-folder-structure.md`'s
history still showed a column that should have been dropped two days after its own drop was
recorded as done.
