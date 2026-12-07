# D-014, 2026-12-04, Referrer-turnover schema was missing from production after the code deployed

Decision/incident record: the referrer-turnover-question feature (task #20) was pushed to `origin`
and the client's live repo, and deployed to `https://vanoepen.vercel.app/`, with its matching
database migration (`supabase/schema/0109_referrer_turnover_question.sql`,
`0110_referrer_credit_note_compliant_document.sql`) never applied to the live Supabase project.
Found and fixed the same day, not left open.

What actually broke, live, for an unknown window before the fix: `useUpdateCustomer`
(`src/data/outgoing-invoices/outgoing-invoices.ts`) unconditionally writes `tax_number` on every
customer save, and `public.customers.tax_number` did not exist on production -- so **every customer
edit, for any customer, anywhere in the live Hub, failed** with a Postgres "column does not exist"
error. This is not feature-flag-gated; it is the plain customer-edit dialog, always reachable.
`mark_referrer_bonus_paid` and `create_referrer_credit_note` were silently still their OLD
pre-change bodies on live (the `CREATE OR REPLACE` in the missing migration never ran), so those two
were not broken, just not yet carrying the new turnover-question gate -- confirmed no bonus was
sitting in `awaiting_bank_details` at the time, so nothing was blocked mid-flight by the gap either
way.

Why this happened: the agent that built this feature tested it thoroughly against a local database
(7 functional tests through real RLS, all passed) and I accepted that report as sufficient before
pushing. I pushed the code to origin and the client's live repo, triggering a live deploy, without
separately applying the matching schema to the live Supabase project or checking that the two were
actually in sync. Local testing proves the code and schema agree with each other; it does not prove
either one has reached production.

Fix: applied `0109_referrer_turnover_question.sql` and
`0110_referrer_credit_note_compliant_document.sql` directly to the live project (both files are
written re-runnable, `if not exists`/`create or replace` throughout, safe to run twice). Confirmed
live afterward: all three new columns exist, `mark_referrer_bonus_paid` now includes the turnover
check, `create_referrer_credit_note` now has the full compliant-document branch.

Standing rule this should have already been, made explicit now: **a schema-carrying change is not
"pushed" until both the code and its migration have reached the live project.** Pushing code that
depends on a migration without confirming the migration already ran (or applying it in the same
step) is a live-breaking action, same severity as a bad migration itself, not a lesser one because
the SQL itself was already proven safe locally.
Source: found while asked to account for whether this feature's live claims had been checked.
