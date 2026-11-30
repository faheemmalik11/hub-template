# Open Items

One entry per feature ask or question found in a client message. Status is one of: new, planned,
answered, done. Once an item is answered or done, move it to OPEN-ITEMS-ARCHIVE.md.

Entry shape:

## YYYY-MM-DD, ASK, short title
Source: conversation/<file>
Status: new

## YYYY-MM-DD, QUESTION, short title
Source: conversation/<file>
Status: open

---

Entries below migrated 2026-11-30 from this worktree's own `planning/communication/sessions/`
log, archived in full at `.dev/client/history/sessions/`.

## 2026-10-15, QUESTION, BANKSapi/Pleo credentials and the bank-connections permission
Still unconfigured on the live project. Bank-connect and similar screens show the new friendly
fallback instead of working, until these are set up.
Source: .dev/client/history/sessions/2026-10/2026-10-15-supabase-link-and-error-handling.md
Status: open

## 2026-10-15, QUESTION, referrer payout timing
Pay the referrer immediately, or only once the customer's own commission is received. Raised in
the 20 Oct call, still Lea and Robin's decision. Van Oepen's later answer (11 Nov) was "invoice
issued", see the 2026-11-11 entry below, but the underlying UI rebuild is still open.
Source: .dev/client/history/sessions/2026-10/2026-10-15-supabase-link-and-error-handling.md
Status: open

## 2026-11-11, ASK, rebuild referrer settings as a stage-based choice
`referrer_payout_timing`/`referrer_tier_counts_status` need rebuilding as a stage-based choice
(notarisation / invoice-issued / commission-received), not the current two hardcoded values. Van
Oepen's answer for both is invoice issued. The 4th referrer tier (€2,000+) was an internal
assumption and must be editable in the UI, not hidden.
Source: .dev/client/history/sessions/2026-11/2026-11-11-briefing-review-and-cleanup.md
Status: open

## 2026-11-11, QUESTION, due-date gate policy
Still needs a decision. Raised alongside the referrer-settings rebuild and the permission
pull-back.
Source: .dev/client/history/sessions/2026-11/2026-11-11-briefing-review-and-cleanup.md
Status: open

## 2026-11-12, ASK, test outgoing/commission invoice push edge cases live
406 rejection cases, the rate limit, the attachment-size limit, and a brand-new vendor contact
are still untested against the real Lexware account. A retry after a partial push failure can
still create a duplicate voucher.
Source: .dev/client/history/sessions/2026-11/2026-11-12-lexware-live-testing-and-bank-switchoff.md
Status: open

## 2026-11-16, ASK, clean up four real test Lexware invoices
Lexware only allows voiding, not deleting, a finalised invoice. Paused to confirm which of the
four the user already touched themselves before voiding any.
Source: .dev/client/history/sessions/2026-11/2026-11-16-payment-due-date-testing-and-lexware-dunning-fix.md
Status: open

## 2026-11-27, QUESTION, is referrer_contact just a relabelled partner relationship
Likely just another relabelled `partner`-type PropStack relationship, not a new custom field.
Needs the live PropStack admin UI to confirm. On hold.
Source: .dev/client/history/sessions/2026-11/2026-11-27-fabian-26nov-reply-and-reporting-leak.md
Status: open

## 2026-11-27, QUESTION, should bonuses.suggest_referrer be switched off
Still on live, awaiting confirmation either way.
Source: .dev/client/history/sessions/2026-11/2026-11-27-fabian-26nov-reply-and-reporting-leak.md
Status: open

## 2026-11-27, QUESTION, where did Nicole Kemmerich's admin role come from
Holds admin rights nobody recalls granting. Not investigated.
Source: .dev/client/history/sessions/2026-11/2026-11-27-fabian-26nov-reply-and-reporting-leak.md
Status: open

## 2026-11-27, QUESTION, does van Oepen's book-keeping tenant run date_type_issuer naming
Needs book-keeping's own admin-registry database to confirm, not available from this Hub. This
Hub's own `filename_settings.convention` is still the default, not `date_type_issuer`. Worth
confirming with Fabian.
Source: .dev/client/history/sessions/2026-11/2026-11-27-fabian-26nov-reply-and-reporting-leak.md
Status: open

## 2026-11-30, QUESTION, build the realised-price write-back now, and how to tell Fabian
The technical reason to wait on a Nik conversation no longer applies (see DECISIONS.md), but
whether to build it now, and whether/how to tell Fabian his Nik-check assumption doesn't apply,
is his call, not a technical one.
Source: .dev/client/history/sessions/2026-11/2026-11-30-nik-not-needed-for-realised-price.md
Status: open
