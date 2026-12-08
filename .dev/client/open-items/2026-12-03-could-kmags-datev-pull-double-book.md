# 2026-12-03, QUESTION, could KMAG's DATEV pull double-book anything the Hub sends

Fabian (section F.4): the tax adviser confirmed on the call that KMAG pulls data out of Lexware
actively through the DATEV interface, not by manual export as Ayla had assumed. Worth checking
whether anything the Hub sends to Lexware could arrive twice on his side as a result.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: open

Investigated 8 Dec 2026. Both Lexware push paths are solid, traced in detail:
- **Outgoing invoices** (`supabase/functions/lexoffice-invoice-push`): no dedup-before-write, but
  the claim gate is permanently non-reclaimable once set, so a stuck row just fails every retry
  (including the UI's own retry button) rather than creating a second Lexware invoice. A genuine
  UX gap (a stuck invoice needs manual intervention), not a duplication risk.
- **Documents/purchase vouchers** (`supabase/functions/lexoffice-document-push`): the opposite,
  correct-by-construction design -- `findPurchaseVoucher` runs before every create, even on a
  fresh claim, so a retry can never duplicate.

**Real gap found, upstream of both push paths**: `create_deal_invoices`
(`supabase/schema/0054_deal_crm_change_detection.sql:92-146`, the function that creates the
`outgoing_invoices` rows a deal's own "Create invoices" button inserts, which the
`after insert` trigger then auto-pushes to Lexware) has a check-then-act race: it reads
`status = 'approved'`, inserts the invoice rows, then separately updates the deal to `'invoiced'`
-- no row lock, no atomic guard. Two near-simultaneous calls for the same deal (two tabs, or a
client-side retry racing the original click) can both pass the check before either commits, both
insert their own full set of commission invoices, and both get pushed to Lexware independently --
two real, valid Lexware invoices for one commission. No unique constraint on `outgoing_invoices`
catches this after the fact (`accounting_external_id` is unique, but each duplicate gets its own
distinct Lexware id). The UI's own double-click guard (disabled button + confirm dialog,
`src/routes/commission-deals/$id.tsx:638`) stops an accidental double-click in one tab, not two
tabs/sessions racing each other -- realistic here since admin, bookkeeper and brokers can plausibly
have the same deal open at once.

This is the actual double-booking risk, not the Lexware push side -- and it isn't specific to
KMAG's DATEV pull at all: any duplicate Lexware invoice would already be wrong inside Lexware
itself, KMAG just inherits it. Distinct from the already-open edge-case testing item
([[2026-11-12-test-outgoing-commission-invoice-edge-cases-live]]), which is about the push itself
(rate limits, 406s, attachment size), already well-guarded.

Fixed and applied live, 8 Dec 2026 (generic -- landed on `dev` first, then merged into
`van-oepen`, since `create_deal_invoices` is shared code every client with commission deals uses):
added `for update` to the function's initial `select ... into v_deal`, locking the deal row for
the rest of the transaction. A second concurrent call for the same deal now blocks on that same
select until the first call commits, then re-reads the now-`'invoiced'` status and hits the
existing "is not approved" check itself, instead of both racing past it. One clause, no
restructuring. `supabase/schema/0119_create_deal_invoices_atomic_approval_check.sql` /
`supabase/migrations/20261208170000_...`. Verified live via `supabase db dump` that the deployed
function body actually contains `for update` (not just tracked as applied).
Status: resolved.
