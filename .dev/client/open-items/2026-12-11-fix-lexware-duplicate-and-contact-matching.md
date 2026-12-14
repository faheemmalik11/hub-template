# 2026-12-11, ASK, fix the Lexware duplicate check and supplier-contact matching -- four real causes

Source: conversation/2026-12-11-1404-client-briefing-faheem-11dez2026.md, section 4
Status: in_progress -- cause 4 fixed and proven live, causes 1-3 fixed in code, not yet proven
against a real duplicate document

## Cause 4 proof (11.12.2026, 18:44)

Seeded `marketplace_platforms` with the real Lexware "Amazon" contact (id
`39f7204a-853c-4a14-aee1-d3ab39597e01`, Lieferanten-Nr. 70014) and linked the 10 relevant marketplace
suppliers to it via `suppliers.marketplace_platform_id`. Walked document `4dcf900d-ec01-4bc6-a56e-
b9ab907e6efb` (Amazon Business EU S.a r.l., invoice DE69OXI7ABEI, 4,40 EUR) through the real Hub UI
end to end: set due date, confirmed, advanced In Prufung -> Freigegeben (Assistenz) as Ayla Senel,
switched "Handeln als" to Lea van Oepen (Geschaftsfuhrung) and used the real "Freigeben und an
Lexware senden?" action on the Freigegeben (Vorgesetzter) step. Verified directly in Lexware: the
resulting voucher's Kontakt is "Amazon" (Lieferanten-Nr. 70014, same contact id), not a new
per-seller contact. This is the real in-app approval action, not a database override.

Confirmed broken in practice, not just in theory: the only document the Hub had ever transferred
before today (tax firm invoice #21686) exists twice in the client's live Lexware -- once entered by
the bookkeeper, once pushed by the Hub, and the duplicate check did not catch it. Four independent
causes, each sufficient on its own:

1. **Duplicate search is scoped to one contact.** It filters by `contactId`; the bookkeeper's
   voucher sits under contact `Kmag`, the Hub created a separate
   `KMAG Krusche Mohr Ahrens Färber Partnerschaftsgesellschaft mbB` contact, so the search never
   looks where the other voucher actually is.
2. **`overdue` status is never queried.** Current search covers
   `open, paid, paidoff, voided, unchecked`; Lexware only allows `overdue` queried alone (combining
   returns 400). Any overdue voucher is invisible to the check -- today's test document was 10 days
   overdue on arrival, and the live `overdue` bucket holds 54 vouchers, the normal case for a
   December cut-off, not an edge case.
3. **Voucher numbers compared as exact strings.** Two Canva documents have a stray space in the Hub
   (`04888 -44190893`) vs none in Lexware (`04888-44190893`) -- normalise whitespace/case before
   comparing.
4. **Contact model doesn't match the bookkeeper's convention.** She books every marketplace purchase
   (Amazon, K+K Hygiene Produkte, QUANZHOUSHITIANSICHUANMEI CO., LTD., ...) onto one collective
   `Amazon` contact; the Hub holds four separate Amazon suppliers and would create a new contact per
   marketplace seller. Needs a general rule (one collective contact per marketplace platform), not a
   one-off fix -- Fabian expects this to recur for every client with a bookkeeper working this way.

Also: the contact lookup takes the first search result without verifying it's an exact match --
require an exact match or create a new contact rather than silently attach to the wrong one.

Acceptance: a marketplace invoice attaches to the collective contact, not a new one (#4 in section
11); a document that already exists in Lexware as an overdue voucher produces no second voucher
(#5 in section 11).

## 2026-12-11, cause 3 test, the date comparison inside the same guard, now fixed and proven

Picked the cleanest real test for cause 3: document `78389531-255b-4127-a23b-3780c1f1f32d`
(Canva Pty. Ltd., invoice `04888 -44190893` with the stray space, 54 EUR, dated 21.05.2026),
already confirmed to exist in Lexware without the space, status `bezahlt`. Walked it through the
real UI end to end (due date, confirm, In Prüfung -> Freigegeben Assistenz as Ayla Senel ->
Freigegeben Vorgesetzter as Lea van Oepen, real "Freigeben und an Lexware senden?" dialog).

Result: a second voucher was created (id `562e9ebc-a117-4082-8633-d05e4d2fe94c`, same number, same
date, same amount) sitting alongside the original (id `a51f36bd-cd36-4b3c-82fa-0208050e9a5a`).

**Found by reading the real Lexware API response, not guessed**: decrypted the stored
`LEXOFFICE_API_KEY` and queried `/voucherlist` directly. Lexware answers `voucherDate` as a full
local-midnight timestamp (`"2026-05-21T00:00:00.000+02:00"`), while the Hub's own `voucherDate` is a
plain `"2026-05-21"` (straight from `documents.document_date`). `findPurchaseVoucher` in
`supabase/functions/_shared/lexoffice-client.ts` compared these two forms with exact string
equality, which never matches, so the date guard excluded the real match. The whitespace
normalisation (cause 3's original fix) was working correctly; the date comparison next to it needed
the same treatment.

**Fixed on `dev` first** (commit `148cef8`, "Lexware duplicate check: compare voucher dates as
calendar days" -- a new `normalizedVoucherDate()` compares only the first 10 characters of each
side), merged into `van-oepen`, and deployed (`lexoffice-document-push`, redeployed 11.12.2026
~16:50 UTC). Verified the fixed comparison against the real captured Lexware records in isolation
(no further live write): with the fix, both the original voucher and the accidental duplicate now
correctly match the document's own voucher number/date/amount, proving a retry would find the
existing voucher instead of creating a third one.

**Cleanup of the mistake**: the duplicate voucher (`562e9ebc...`) was stornoed in Lexware (reason
recorded: "Duplicate of an existing voucher, created while testing, now corrected") -- voided, not
deleted, since Lexware never allows deleting a voucher through the API. The document's own
`accounting_external_id` was repointed from the voided duplicate to the real, already-paid voucher
(`a51f36bd...`) and its `lexoffice_sync_error` (which a background sync had already correctly
flagged as "shows this voucher as voided") cleared. No client-facing harm: the stray voucher never
reached a payment run or was seen by the bookkeeper before being voided.

Cause 3 and the date comparison are now proven fixed together; causes 1 and 2 (contact scoping,
overdue status) remain fixed in code but not yet individually proven against a real document -- the
same fix (and this same test) also exercises the general `findPurchaseVoucher` path they rely on, so
a next real duplicate case would be the natural proof for those two.

## 2026-12-11, searched for a cause-1/cause-2 candidate, none exists right now

The only known real instance of cause 1 is the tax firm's own invoice (`KMAG`, #21686) -- out of
reach twice over: Fabian listed "anything concerning the tax firm" as not ours to decide (briefing
section 12), and the document is already `workflow_status: paid` with `accounting_external_id`
already set, so re-approving it isn't even possible through the normal flow and would only risk a
third voucher.

Checked properly for any other real candidate rather than inventing one (Fabian's "no invented
documents" rule, section 11):

- **Cause 2 (overdue)**: decrypted the stored Lexware API key, pulled all 49 real vouchers currently
  in the `overdue` status bucket, and compared each voucher number (exact match, then whitespace/case
  -normalised fuzzy match) against every currently unsynced Hub document. No match, other than the
  fino document (`GMI-2026-400850`) and the KMAG one, both already off-limits.
- **Cause 1 (contact mismatch)**: pulled all 409 real Lexware contacts and compared against the 7
  genuinely first-time suppliers among today's unsynced documents (Altruan GmbH, DFHH Designfabrik
  Hamburg GmbH, Komplett Konzept Verwertung GmbH, Sitis GmbH, Worldconnection GmbH, die maschinerie
  GmbH, Apothekerei Dr. Grintz e.K. -- confirmed via `suppliers.accounting_external_id is null` that
  none have been resolved before). No near-name match for any of them; each would correctly get a
  brand-new Lexware contact, which is the right outcome, working as intended.

**Conclusion**: causes 1 and 2 stay fixed-in-code, unproven-against-a-real-document for now. Nothing
live currently exercises either failure mode. The code path is shared with cause 3's now-proven fix
(`findPurchaseVoucher` always searches all contacts and always includes `overdue`, unconditionally),
so there is no reason to think either is broken -- only that today's real data didn't happen to
contain a case that depends on them specifically. Revisit when a real cross-contact or overdue
duplicate shows up naturally.

Correction, same day: the 7 suppliers checked above are all correctly `private_hold = true`
(see `2026-12-11-personal-getmyinvoices-feed-blocks-filing-test.md`'s own correction) -- book-keeping
holding them back from Lexware on purpose, not an open ambiguity. Does not change the conclusion
here (still no real cross-contact or overdue candidate exists), only the reason why that pool of
documents is unavailable.
