# D-017, 2026-12-16, `v_documents_list` missing the `is_direct_debit` column

Decision/incident record: a third occurrence of the same class as
[[D-015-migration-tracked-as-applied-but-ddl-never-ran-outgoing-invoice-filing-folder-id]] and
[[D-016-third-migration-tracked-as-applied-ddl-never-ran-drop-outgoing-invoice-filing-folder-id]],
different cause this time, same symptom: a column the frontend depends on was never actually
present on this client's live `v_documents_list` view.

Found via a client report that the entire Incoming Invoices screen (real, non-practice data) was
unloadable, showing the Hub's own generic "document list cannot be loaded, this is a database
problem" banner. Confirmed live with a direct query:
`GET /rest/v1/v_documents_list?is_direct_debit=eq.false...` returned
`42703: column v_documents_list.is_direct_debit does not exist`.

Root cause, not drift this time but a genuine gap in the repo's own schema: `v_documents_list`
selects `d.*` plus a handful of named computed columns (`supabase/schema/0012_views.sql`, last
replaced by `0052_document_views_pick_up_lexoffice_columns.sql`). `src/data/documents/documents.ts`
filters on `is_direct_debit`, computed via the existing `public.is_direct_debit(payment_method)`
function, but no schema file ever added that computed column to the view's own select list. Grepped
every schema file touching this view; confirmed absent in all of them, not just missing on this one
client's database.

Fixed: `supabase/schema/0127_v_documents_list_is_direct_debit_column.sql` on `dev` (generic, every
client's view has the same gap), rebuilding all three dependent views
(`v_documents_list`/`v_documents_search`/`v_documents_review`) together, same pattern 0052 already
established, since replacing only the bottom one leaves the other two frozen on the old column
list. Applied live to van Oepen via `supabase/migrations/20261216190000_...sql` (`supabase db push`,
confirmed via `--dry-run` first that exactly this one migration was swept in). Verified live
afterward: the exact failing query now succeeds, and the real Incoming Invoices screen loads
correctly in the browser.

Downstream effect, also confirmed: the onboarding practice tour's "company isn't loading" report
and exercise 3 ("Übung 3") not loading at all were very likely consequences of two *other* issues
found the same session (practice documents stuck forever on "Beleg wird gelesen" because
book-keeping deliberately skips every `is_demo` row, and a stuck global `activeTaskId` session flag
that blanks every onboarding-tour page once set), not this column gap. See the matching open-items
files for the practice-mode fixes.

Standing rule, same as D-015/D-016: a database error containing "does not exist" on a view/column a
screen depends on is reason enough to check live directly, not assume the repo's own schema file is
what's deployed, or that the gap was deployment drift rather than a feature that was simply never
finished on the Hub side either.
