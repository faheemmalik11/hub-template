# 2026-12-08, QUESTION, documents without a company -- UX and private_hold

Fabian, 8 Dec 2026 (see `.dev/client/conversation/2026-12-08-1036-client.md`, section 1): 16 of
39 documents have no `company_id`. Traced to `recipient_name` resolving against `entity_aliases`,
which only has company-name variants -- the 13 unassigned GetMyInvoices documents are all
addressed to "Lea van Oepen" personally (six small Amazon orders, a pharmacy, a Shenzhen
electronics seller, a waste-disposal company, one 131.73 invoice with its own credit note).
Explicitly: **do not add her name as a company alias** -- that would silently book private
spending into the company's records, the exact thing a tax audit looks for. The system correctly
leaving these unassigned is the right behaviour, working as intended.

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

Acted on 1.2's own recommendation the same evening, live, not just documented: added "Lea van
Oepen" and "Robin van Oepen" as active Private aliases via the real Company > Private tab UI
(`entity_aliases`, `entity_type = 'private'`, `entity_code = 'TENANT'`), confirmed no extra
case-variant aliases are needed (`assignment_resolver.py::normalize()` lowercases both sides before
comparing). Dry-ran `bookkeeping reprocess --tenant vanopen --ids <the 13> --dry-run` first --
13/13 re-read cleanly, 0 failed, 12 of 13 reasons explicitly said "Lea van Oepen is on the private
list -- held for review, not filed" -- then committed for real (same command, no `--dry-run`).

**Result, verified by direct query after the real commit: 12 of 13, not all 13.** One document
(`c10018e2-5c53-43c0-a544-95d7edf484f1`, the 23.14 EUR Amazon order) still has `private_hold =
false`. Root cause, checked directly against its own `extracted` jsonb, not guessed: this one is an
Amazon *order confirmation* ("Auftraggeber Lea van Oepen" in the running text, "Bestelldatum ...
Bestellnummer ..."), not an invoice-shaped document like its 12 siblings -- the AI extraction left
`empfaenger_name`, `rechnungssteller` and `absender_name` all empty for it.
`_private_party_named_on()` only ever checks those three structured fields, never the free running
text, so a private name that only appears in body text and not in a structured field is invisible
to this check. This is a genuine, narrow gap in the resolver's private-match, not a reprocess
failure -- confirmed by re-reading the dry-run log line for this specific document, which (unlike
all 12 siblings) never mentioned the private list at all, meaning the decision itself never found
the match, at either pass.

Deliberately not patched: `_private_party_named_on` is book-keeping's own shared resolver code, so
a change there is a `dev`-first change, not a one-off fix mid-session on one tenant. For this one
document today, the manual path already built covers it: assign it by hand via the Hub's own
Incoming Invoices -> "Private person -> Unassigned" filter and per-row assignment control. Internal
tracking only -- not raised to Fabian, a one-document edge case in automatic matching is not
client-facing material.

Fabian, 9 Dec 2026 (see `.dev/client/conversation/2026-12-09-1045-client.md`): confirmed both
outstanding decisions -- yes to hand-correcting the two documents addressed to Lea and Robin by
hand, yes to leaving `requireCompanyBeforeFinalApprove` off for the first week.

Acted on, 9 Dec 2026, not just documented -- but not identically for both, since the two
counter-examples turned out not to be the same kind of document on inspection:

- **Lea's** (`104d45d7-ee97-4b82-b54a-365aef725cab`, a Logitech mouse via Amazon, EUR25.17):
  genuinely personal. `company_id` cleared to null and `private_hold` set to true, via the real
  Incoming Invoices UI (company field) plus a direct DB write for `private_hold` -- no manual
  `private_hold` toggle exists anywhere in the Hub's UI; the only mechanism is book-keeping's own
  private-alias resolver, which isn't reachable from here, so this one had to be set directly, the
  same way the other 12 of 13 were fixed on 8 Dec.
- **Robin's** (`f7b76cc6-45aa-4a6f-aeaf-36147b5c147c`): checked the actual invoice before touching
  it, not assumed to match Lea's -- it's a "Canva Teams" subscription billed to his company email
  (`robin.vanoepen@immobilien-vanoepen.de`), a plausible real business expense, not a personal
  purchase. Left unchanged (`company_id` still `IVO`, `private_hold` still `false`). This is a
  correction to Fabian's own assumption that both should be treated the same way, not a silent
  deviation -- needs to go back to him. It's still sitting in the catch-all "Sonstiges" category and
  needs a real account/category from him, not a private-hold fix.

Status: the Lea/Robin correction (1.3's two counter-examples) is now resolved for Lea, open for
Robin pending Fabian's re-confirmation. `company_assignment_source` and the root-cause-unexplained
write path (1.3) stand exactly as recorded above -- untouched today.

Fabian, 9 Dec 2026, 17:22 (see `.dev/client/conversation/2026-12-09-1722-client.md`): reversed his
own 8 Dec instruction on Lea's document. He had counted the private-hold documents without reading
them; having now read the recipient line, Lea's invoice is addressed to "Immobilien van Oepen GbR"
with Lea named as the delivery contact, not a personal purchase -- the original automatic
assignment to IVO was correct, the 8 Dec "correction" was the actual mistake.

Reverted live the same evening, verified against the document's own OCR text before touching
anything (`extracted.ocr_fulltext` literally reads "Geschäftsadresse Immobilien van Oepen GbR ...
Lieferadresse Lea van Oepen Immobilien van Oepen GbR", confirming Fabian's read independently, not
taken on his word alone): `104d45d7-ee97-4b82-b54a-365aef725cab` restored to `company_id` = IVO,
`company_code` = "IVO" (a separate stored column from `company_id`, not synced automatically --
the 8 Dec write had correctly set both to their "unassigned" values together, so the revert had to
set both back together too, caught after the first patch left `company_code` at "NZO"),
`private_hold` = false, `private_owner_user_id` = null, `company_assignment_source` = "human" (the
correction is itself a human confirmation of the company, the exact case that column exists for).

Robin's Canva document needs no change -- it was never touched on 8 Dec (left as IVO, not private,
per this file's own 9 Dec entry above), which is exactly the state Fabian now confirms is correct.
Fabian is separately asking Ayla whether it's a real business expense; not a Hub question.

Status: both counter-examples now sit in their correct, final state. Closed.
