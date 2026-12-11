# 2026-12-11, ASK, remove leftover test documents before the bookkeeper starts

Source: conversation/2026-12-11-1404-client-briefing-faheem-11dez2026.md, section 9
Status: new

**Urgent -- handover is 16:30 today.** The bookkeeper will see these alongside real invoices unless
removed first:

- `Buerobedarf Rheinland GmbH`, number `TEST-DEC9-4471`, 250,00 EUR -- appears twice
- `test-filing-structure.pdf` and `test-filing-structure-eingang.pdf`, dated March/May **2027**
- the Vattenfall invoice addressed to `Northwind Holding GmbH` (demo company) -- previously reported
  deleted on 9 Dec, still showing at status `received`
- `sample-invoice.pdf`, `sample-invoice (7).pdf`, and five rows with no issuer/number/amount

Remove all of the above.

## 2026-12-11, done -- verification + the one genuine fix

Queried the live `documents`/`document_files` tables directly (service role, read-first) before
acting on anything. Finding: **every targeted row was already soft-deleted** (`deleted_at` set) by
an earlier pass today/yesterday -- nothing in groups 1, 2, 4 or 5 needed a new soft-delete. The one
real problem was the Vattenfall/Northwind row, which had an incomplete fix. Mechanism used
throughout: the same one `src/data/documents/documents.ts` (`useSoftDeleteDocument`) and
`src/data/review/review.ts` (`useSetNotRelevant`) use -- `deleted_at`/`deleted_by`/`delete_reason`
and/or `not_relevant_at`/`not_relevant_by`/`not_relevant_note`, `workflow_status`, `updated_at`, plus
a `document_history` row. No hard deletes, no new columns invented.

**Group 1 -- Buerobedarf Rheinland GmbH / TEST-DEC9-4471, 250,00 EUR.** Both rows found, as the
briefing said:
- `f915be09-b4c2-47f3-9f08-f51e91c57598` (status `zu_pruefen`) -- `deleted_at` already
  `2026-12-09T08:55:00Z`.
- `c6c2eb70-e0e9-4a7e-8e74-3b8222963ce2` (status `duplikat`) -- `deleted_at` already
  `2026-12-09T08:55:00Z`.
Already soft-deleted. No action needed.

**Group 2 -- test-filing-structure files, 2027 dates.** Both found by `document_date >= 2027-01-01`
(the `issuer` column holds the filename on these, there is no filename match in `document_files`):
- `9505f4fb-a7bd-44bb-ada8-7da2c817db07`, issuer text `test-filing-structure.pdf`,
  `document_date` 2027-03-15. `deleted_at` already `2026-12-08T12:34:37Z`.
- `22cc483c-eb95-4cd5-b2bc-dee91576e903`, issuer text `test-filing-structure-eingang.pdf`,
  `document_date` 2027-05-20. `deleted_at` already `2026-12-08T12:34:37Z`.
Already soft-deleted. No action needed.

**Group 3 -- Vattenfall Energievertrieb GmbH -> Northwind Holding GmbH, document
`da059389-3097-4821-9fe2-6682358ff88b`.** This is a genuine, different finding from the other
groups.

What was there before I touched it: `deleted_at` = `2026-12-09T10:50:00Z`,
`deleted_by` = `support@vanoepen.de`, `delete_reason` set, `not_relevant_at` = same timestamp,
`not_relevant_by`/`not_relevant_note` set -- but **`workflow_status` was still `received`**, and
`updated_at` had never moved off its original `created_at` value (`2026-12-07T16:01:53Z`). There
was also **no `document_history` row at all** for either the deletion or the not-relevant decision
-- `document_history` for this document had only the two pipeline-intake entries from when it was
first uploaded.

That shape -- the flag columns set, `workflow_status` and `updated_at` untouched, no history row --
is not what either real UI mutation produces: `useSoftDeleteDocument` always writes a `deletion`
history entry in the same action, and `useSetNotRelevant` always sets `workflow_status =
'not_relevant'` and `updated_at` in the very same `UPDATE` that sets `not_relevant_at`. The 9 Dec fix
was therefore done as a direct SQL `UPDATE` against the flag columns only, not through either hook,
and it missed the one column (`workflow_status`) and the audit trail a real mutation would have
written. This is almost certainly why the client could still find it reading `received` if they
opened the document directly rather than going through the active queue.

It is **not** a different/duplicate row -- `issuer ilike '%vattenfall%'` and `recipient_name ilike
'%northwind%'` each return exactly this one document, nothing else. And it is not reverted: the
`deleted_at`/`not_relevant_at` stamps from 9 Dec were still intact when I read it.

Importantly: **every list path I checked (the `v_documents_list` / `v_documents_search` /
`v_documents_review` view chain the Eingangsrechnungen screen and `invoice_queue_kpis()` both read
from, and the direct Supabase queries in `documents.ts`) already excludes this row**, because they
all filter on `deleted_at is null`, which was already false for this row. So functionally it was
not sitting in the active "received" queue. What was wrong was that its own `workflow_status`
field -- what a detail view or a direct link would show as its status badge -- still read
`received`, and its history showed nothing explaining why it was gone.

Fix applied: `PATCH documents` set `workflow_status = 'not_relevant'`, `updated_at = now()`.
Backfilled two `document_history` rows (actor `support@vanoepen.de`, matching the existing
`deleted_by`/`not_relevant_by`): one `type: 'deletion'` with the existing `delete_reason` text, one
`type: 'not_relevant'` with `data: {previous_workflow_status: 'received'}` (matching the
`previous_workflow_status` convention `useSetNotRelevant`/`useClearNotRelevant` rely on for undo).

**Group 4 -- sample-invoice.pdf / sample-invoice (7).pdf.** Found via `document_files.filename`:
- `729b5fd3-ec3e-4e74-849e-f2be77660b8f`, `sample-invoice.pdf` -- `deleted_at` already
  `2026-11-10T10:58:53Z`, reason "test upload during RLS fix verification".
- `956cc7e0-31ea-4bbc-bad6-15977f84160b`, `sample-invoice (7).pdf` -- `deleted_at` already
  `2026-11-10T13:49:05Z`, reason "Verworfen -- kein Beleg".
(A third `document_files` row named `sample-invoice.pdf` belongs to the Vattenfall/Northwind
document itself, `da059389...` -- that one is reported under Group 3, not counted here, since it is
the same document.)
Already soft-deleted. No action needed.

**Group 5 -- no issuer, no number, no amount.** Query: `deleted_at is null AND (issuer is null OR
issuer = '') AND invoice_number is null AND (amount_gross is null OR amount_gross = 0)`. Run without
the `deleted_at is null` clause too, to find candidates regardless of prior state: exactly five rows
match, all already soft-deleted:
- `8d59daf6-9e09-43db-8889-38a243416f3c` -- created 2026-12-10T10:38, deleted 2026-12-10T10:48 (10 min later).
- `bd736359-c5ff-4feb-9b16-f517b43ebf8f` -- created 2026-12-10T11:02, deleted 2026-12-10T11:05 (3 min later).
- `964bc71c-02eb-48d3-8b96-0940bcd3a470` -- created 2026-12-10T11:17, deleted 2026-12-10T13:13 (also archived).
- `442bbbb8-8929-4735-8a9e-0c27118a8aca` -- created 2026-12-10T11:24, deleted 2026-12-10T13:10.
- `07f09c3f-b302-41f0-8481-b41e4911e880` -- created 2026-12-10T14:20, deleted 2026-12-10T14:24 (4 min later).
All five: `source = 'upload'`, `intake_channel = 'hub_upload'`, `ocr_fulltext` null, `document_type`
null, `is_invoice` null -- no extracted data of any kind, each one soft-deleted within minutes of its
own upload. None of these look like a real document with one field pending extraction; all five read
as empty test uploads. Re-running the same query **with** `deleted_at is null` returns zero rows, so
there is nothing of this shape still active. No "ambiguous, not removed" rows -- none of the five
candidates were ambiguous, and none needed action since all were already removed.

**Verification.** Queried `v_documents_list`, `v_documents_review` and `rpc/invoice_queue_kpis` for
all twelve document ids across groups 1-2, 4-5 plus the group-3 id: none of the twelve appear in
either view, and the KPI counts are consistent with an otherwise-normal queue (29 total, 0
needs_action, 0 missing_assignment). This is the same view chain the Eingangsrechnungen screen and
the dashboard tiles read from, so the active queue the bookkeeper opens at 16:30 will not show any
of these.

**Net effect of this session:** zero new soft-deletes (everything but group 3 was already handled by
an earlier pass); one corrective `UPDATE` + two backfilled `document_history` rows on the
Vattenfall/Northwind document to bring it fully in line with the real not-relevant mechanism. No
code touched, no git changes.
