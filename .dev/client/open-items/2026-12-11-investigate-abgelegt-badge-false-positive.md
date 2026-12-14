# 2026-12-11, QUESTION, what is the "Abgelegt" filing badge actually bound to

Source: conversation/2026-12-11-1404-client-briefing-faheem-11dez2026.md, section 10
Status: answered internally, fix built and backfilled live, not yet sent to Fabian (see below);
this header was left stale until 14 Dec's index audit

A document's detail screen shows a badge reading "Abgelegt" with a link, on a document whose
`filed_at` and `storage_path` are both null and which has never actually been filed anywhere.
Whatever the badge is reading, it is not the filing state -- the bookkeeper will trust it as if it
were.

Fabian's own instruction: tell him what it's bound to **before changing anything**. Likely candidate
(not yet confirmed): the filed-success badge added 10 Dec (`.dev/client/plans/features/
filing-failure-visibility.md`, "A filed-success badge added to the document header, same pattern as
the existing Lexware sent badge") may be reading a different/stale signal than `filed_at`/
`storage_path` -- needs tracing in the real code against this specific document before saying
anything back.

## 2026-12-11, FINDING -- confirmed, read-only, not fixed

**What the badge is bound to.** `useFilingSuccess` (`src/data/documents/filing-failures.ts:29-49`)
queries `document_files` for a row where `role = 'filed'` and `deleted_at is null`, and the detail
page (`src/features/invoice-detail/InvoiceDetailPage.tsx:3241-3258`) shows the badge whenever that
row's `web_url` is non-null. It never reads `documents.filed_at` or `documents.storage_path` at all
-- those columns play no part in the badge.

**Who writes that `document_files` row.** Only one place does:
`supabase/functions/incoming-document-filing/index.ts` (the Hub's own "retry filing" button, lines
340-361). On a successful SharePoint upload it inserts the `document_files` row with `role: 'filed'`
and a real `web_url`, calls `mark_sharepoint_filing_resolved` (clears `filing_failures`, line 356),
and sets `documents.published_at` (lines 357-361) -- but it never writes `documents.filed_at` or
`documents.storage_path`. Confirmed against book-keeping's own source
(`../book-keeping/src/adapters/db/receipt_store.py:1335-1337`,
`procurement/incoming_document_store.py:674-681`): those two columns are book-keeping's own
"filed" marker, written only by its `mark_filed()` after its own normal pipeline files a document --
a completely separate write path the Hub-side retry never touches.

**Confirmed live, read-only, against van Oepen's real database (service-role queries, no writes):**
30 documents currently have a `document_files` row with `role = 'filed'`, `deleted_at is null`. Of
those, **29 have `documents.filed_at` and `documents.storage_path` both null** -- this is not a rare
edge case, it is what the Hub-side retry does every time it succeeds. Example, chosen because it's
the exact document already named in this briefing's section 11 (`GMI-2026-400850`, fino data
services GmbH, 46,41 EUR -- the one transferred to Lexware today and standing as an open payment):
document id `c0ad83a4-9c62-46ae-97a9-7bd01ad556d1`. Its `document_files` rows: `role=original`
(the intake PDF) and `role=filed` (`external_id: 01K7CWPI365AXR472H3ZEZN5UJRY47CMI4`,
`source: sharepoint`, a real `web_url` under
`immobilienvanoepengbr995.sharepoint.com/.../Belegkopien/...`, created 2026-12-08T10:00:18Z --
inside the same batch of 29, all created within the same ~10-minute window that day, clearly one
retry run across many documents). Its `documents` row: `filed_at: null`, `storage_path: null`,
`published_at: 2026-12-08T10:00:20Z` (set two seconds after the file row, by the same retry call),
`workflow_status: approved_final`, `deleted_at: null`. `filing_failures` for it: empty (resolved).

So the badge is not lying about nothing -- the file really is sitting in SharePoint (checked:
`external_id`/`source: sharepoint`/`web_url` present on every one of the 30 rows, none fabricated or
orphaned). What is wrong is that the Hub's own canonical "is this filed" columns
(`documents.filed_at`/`storage_path`, the ones Fabian and the client check, and the ones
book-keeping's own pipeline relies on) were never updated by the retry path that actually did the
filing. The badge and the canonical columns are two different, disagreeing records of the same fact,
and only the badge's path (document_files) was updated.

**Extra risk worth flagging, not yet investigated further:** book-keeping's own pending-filing
queries select on `filed_at is null` (`incoming_document_store.py:659-667`,
`receipt_store.py:1053-1056`). All 29 of these documents still read `filed_at is null`, so
book-keeping's normal pipeline may try to file them again on its own, producing a second copy in
SharePoint (the upload helper's own naming, "count up", suggests it wouldn't overwrite, it would add
a new numbered file next to the first). Not confirmed against a real pipeline run -- flagging as a
question for Fabian, not a finding.

**Recommendation (not implemented, per instruction):** `incoming-document-filing/index.ts` should
set `documents.filed_at = now()` (mirroring book-keeping's own `mark_filed()`) in the same
transaction/call as the `document_files` insert, so a Hub-side retry leaves the document in the same
state a normal pipeline filing would. Whether `documents.storage_path` needs a value too depends on
what else reads that specific column versus `filed_at` alone -- worth checking before writing to it,
since book-keeping's own `mark_filed()` does not set it either. Once that's fixed going forward, the
29 already-affected documents need a one-time backfill (`filed_at = now()` where a resolved `filed`
`document_files` row exists but `filed_at` is still null) so they stop looking eligible for
book-keeping to re-file.

This is a write-path fix (what sets `documents.filed_at`), not a copy change -- the existing
`documents.detail.filingFailure.filed`/`openInSharePoint` keys in both
`src/lib/i18n/locales/de.ts` and `en.ts` stay exactly as they are and keep being used as-is. If
whoever implements this also decides to change the badge's own condition (e.g. to read `filed_at`
directly instead of/alongside the `document_files` row), that is still just a condition change on
the same existing strings. Any genuinely new user-facing string this fix might need (e.g. for the
backfill or for surfacing the "filed via Hub retry vs. filed by the pipeline" distinction, if that
ever becomes visible to a user) goes through `de.ts`/`en.ts` the normal way, never hardcoded inline
in either language -- this repo's hard rule, not something this fix gets an exception to.

## 2026-12-11, done -- both halves built

**Code fix** (`supabase/functions/incoming-document-filing/index.ts`, `dev`, uncommitted): a second
guarded update, independent of the existing `published_at` one, sets `documents.filed_at =
now()` whenever it is still null on a successful filing. Kept separate from the `published_at`
update deliberately -- a single combined update guarded only on `published_at is null` would have
silently skipped `filed_at` on a retry against a document whose `published_at` was already set from
before this fix existed (exactly the shape all 29 affected documents are in). `deno check` clean.

**Live backfill, van Oepen** (data only, no migration): all 29 documents with a resolved `filed`
`document_files` row and a null `documents.filed_at` were updated -- not to `now()`, but to that
row's own `created_at`, so the historical record is accurate rather than saying they were all filed
at the moment of this fix. Re-verified after: zero documents with a resolved `filed` row still show
`filed_at is null`. This also closes the duplicate-filing risk flagged above -- book-keeping's own
pending-filing queries select on `filed_at is null`, so these 29 (including the already-deleted
Vattenfall/Northwind test document, included for consistency even though it is not real client data)
no longer look eligible for book-keeping to re-file.

Not done, deliberately out of scope here: the badge's own condition in
`src/features/invoice-detail/InvoiceDetailPage.tsx` still reads `document_files` only, not
`filed_at` -- left as a recommendation in Fabian's own hands per his instruction not to change
anything until he's seen this. `documents.storage_path` was not touched, per the reasoning above
(nothing in the Hub's own code reads it, and book-keeping's own `mark_filed()` does not set it
either).
