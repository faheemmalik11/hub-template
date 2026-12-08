# 2026-12-08, QUESTION, documents without a company -- UX and private_hold

Fabian, 8 Dec 2026 (see `.dev/client/conversation/2026-12-08-1036-client.md`, section 1): 16 of
39 documents have no `company_id`. Traced to `recipient_name` resolving against `entity_aliases`,
which only has company-name variants -- the 13 unassigned GetMyInvoices documents are all
addressed to "Lea van Oepen" personally (six small Amazon orders, a pharmacy, a Shenzhen
electronics seller, a waste-disposal company, one 131.73 invoice with its own credit note).
Explicitly: **do not add her name as a company alias** -- that would silently book private
spending into the company's records, the exact thing a tax audit looks for. The system correctly
leaving these unassigned is the right behaviour, not a bug.

What he actually needs, three questions:

1. **Document-without-company UX in daily use**: is an unassigned document visible to the
   bookkeeper? Can she mark it not relevant? Does it block anything? `not_relevant_at` and
   `private_hold` columns exist -- unclear from the data alone whether the path actually works.
2. **`private_hold`, privacy**: what does it actually do, and does anything reach it
   automatically? Privately-addressed documents belonging to the managing director (pharmacy
   invoice included) are sitting in a system the bookkeeper opens on day one. If nothing reaches
   `private_hold` automatically, say so plainly before go-live, not after.
3. **`company_assignment_source`**: empty on all 39 documents. Column exists to record how a
   company was assigned; nothing fills it. Two counter-examples need explaining: one document
   addressed to "Lea van Oepen" DID get a company, one addressed to "Robin van Oepen" DID too.
   Either fill the column, or confirm it's dead code and should be removed.

Source: .dev/client/conversation/2026-12-08-1036-client.md
Status: open

Investigated 8 Dec 2026, verified live against production (database and both repos' code, not
assumed):

**1.1 Document-without-company UX.** Visible to the bookkeeper, yes -- all 16 live
`company_id is null` documents have `private_hold = false`, `not_relevant_at = null`,
`workflow_status = "received"` (live query), no RLS policy or UI filter hides them; they sit in
the normal queue like any other received document. Not just silently present either:
`missing_assignment` is a named, counted metric on a dashboard error-queue card
(`supabase/schema/0051_lexware_sync_error_queue_card.sql`, `0011_functions.sql:1282`), so the
bookkeeper has a reason to look, not an unexplained blank. Marking not relevant is a real, working
mutation (`src/data/review/review.ts`, `useSetNotRelevant`/`useClearNotRelevant`) with a working
restore path. Blocking: no, by default. `InvoiceDetailPage.tsx:2393` hard-blocks moving a
company-less document to `approved_final`, but only if
`tenant_settings.config.approval.requireCompanyBeforeFinalApprove` is on -- confirmed absent from
van Oepen's live config, so it defaults off today. Worth asking Fabian directly whether he wants
this switched on before go-live, since it's the one lever that already exists.

**1.2 `private_hold`.** What it does: real, Postgres-enforced access control, not cosmetic --
three RESTRICTIVE RLS policies on `documents` (`0010_access.sql:407-416`) reduce to
`not private_hold or is_admin() or private_owner_user_id = current_app_user_id()`; a non-admin
bookkeeper's query against a `private_hold = true` row returns nothing. Does anything set it
automatically: **no, plainly, as asked.** The intended trigger
(`assignment_resolver.py::_private_party_named_on`, matching a document's recipient against
`entity_aliases` rows of type `'private'`) was unreachable until today -- the database rejected
`entity_type = 'private'` outright until this session's own fix (`0115_entity_aliases_private_type.sql`).
Even now that the path is open, **zero active `'private'` alias rows exist for any real person**
(confirmed live; the only row is this session's own now-inactive test probe). Direct proof: all 16
null-company documents, pharmacy invoice included, have `private_hold = false`. Nothing has ever
automatically protected a privately-addressed document. The mechanism is now reachable but inert
until someone actually adds "Lea van Oepen" and "Robin van Oepen" as Private aliases via the new
Company detail page UI (Private tab) -- recommend this as an explicit go-live action, not an
assumption that it already happened.

**1.3 `company_assignment_source`.** Why empty on all 39: it is not a log of how the AI assigned a
company (that's the separate, correctly-populated `assignment_source` column -- `"name"`,
`"unresolved"`, etc.); book-keeping's pipeline never writes `company_assignment_source` at all
(grepped, zero references). It is written in exactly one place in hub-template, always literally
`"human"`: the Hub's own "confirm this company by hand" action
(`InvoiceDetailPage.tsx:1111`/`1912`). It is empty simply because nobody has used that specific
manual-confirm action yet -- consistent with Fabian's own section-5 usage table (0 of 56 deals
approved). Not dead code, just unused so far; recommend saying this plainly rather than "fill it
or remove it."

The two counter-examples (`"Lea van Oepen"` -> IVO, `"Robin van Oepen"` -> IVO, both
`assignment_source = "unresolved"`): stronger evidence than before, still not fully solved.
Both rows have `created_at === updated_at` to the millisecond and zero `document_history` rows --
the company was set in the same INSERT that created the row, never corrected after. Both sit
inside one tight batch of 24 documents created 2026-12-03 08:00-08:10; of the 20 bare-personal-name
documents in that exact batch, these are the only 2 with a company, the other 18 (same recipient
strings) correctly got null. Read `resolve()` in full: every branch returning `company_code = None`
pairs it with `assignment_source = "unresolved"`; no branch that sets an actual company ever
leaves the source as `"unresolved"` -- this combination cannot be produced by the resolver as
currently written. Checked both candidate secondary mechanisms (`fill_company_from_siblings` writes
source `"sibling"`, not a match; the second-look recheck path is gated by
`rules.recheck_unknown_recipient`, confirmed off in today's live config, though that config was
edited today and its state on 2026-12-03 is unproven). Honest bottom line: not a live trigger, not
a human correction, not reproducible from the current code -- the actual write path for these two
rows remains unexplained after checking live data, live function/trigger definitions and both
repos' code. Recommend telling Fabian exactly that, with the option to just quietly fix these 2
rows by hand (clear `company_id` to match their 18 siblings) rather than keep chasing a 5-day-old
anomaly with no audit trail.
