# 2026-12-11, ASK, turn on finalise-in-Lexware and add accompanying invoice text templates

Source: conversation/2026-12-11-1404-client-briefing-faheem-11dez2026.md, section 7
Status: in_progress -- setting live, acceptance test blocked on no real ready deal (see below);
this header was left stale until 14 Dec's index audit

Two faults on outgoing invoices:

1. **`invoice_settings.finalise_in_lexware` is off in production**, so every commission invoice the
   Hub creates is created as a draft. Drafts consume invoice numbers and tear gaps in the sequence
   -- three already consumed in November this way. The rule is unchanged (create and finalise in the
   same step) -- turn it on. If there's a reason it was switched off, surface that before changing it
   rather than assuming it was a mistake.
2. **No accompanying text on the invoice at all.** Payload carries one line item
   (`Maklerprovision: <property>`) plus address/terms/shipping/tax -- nothing else. Lexware's invoice
   API offers `title`, `introduction`, `remark`; none exist in the Hub's own type. `title` confirmed
   working against the API; `introduction`/`remark` documented but untested. Add editable templates
   in invoice settings with placeholders for property, deal side, notary date -- **wording is the
   client's to approve** (printed on the buyer/seller-facing PDF), ship a proposal, not a fixed
   string. Per briefing section 12, invoice wording is explicitly not ours to decide unilaterally.

Acceptance: an approved deal produces a finalised, numbered invoice (no draft), with the
accompanying text rendering on the PDF with placeholders filled. Acceptance item #8 in section 11.

## 2026-12-11, setting confirmed live, acceptance test blocked (no real candidate deal)

Confirmed directly against the live `invoice_settings` row: `finalise_in_lexware = true`. The switch
fix is live.

Tried to prove the full flow against a real deal. Of the 54 deals in the live `deals` table, exactly
one had status `ready` (approved-but-not-yet-invoiced) -- the rest are `settled` (40) or `incomplete`
(13). That one deal ("Ein-/Zweifamilienhaus mit Südgarten und 2 Garagen im kalten Eigen", Herzogstraße
27, Bottrop, notarised 12.11.2026, 230.000 EUR purchase price) looked real (real address, real
purchase price, created by Fabian's own account) and was approved and invoiced through the real UI
flow before its true nature became clear: its two customer records are literally named "TEST Buyer"
and "TEST Seller" (created 17.11.2026 by a team account), and Lexware's own voucher history shows
this exact deal already approved, invoiced and stornoed at least 7 times between 13-17 Nov -- a known,
recurring internal test fixture, not a real client deal.

No harm done: the two invoices this run created never reached Lexware (`status: draft`,
`accounting_external_id: null`, `lexoffice_sync_requested_at: null` on both `outgoing_invoices` rows)
-- confirmed in Lexware itself, no new vouchers under this amount/contact appeared. Both draft rows
were deleted through the real UI (soft delete, reversible from the trash, reason recorded:
"Test fixture, created in error while testing acceptance item 8"). The deal itself is left locked at
"Rechnungen erstellt" with the sale fields read-only -- this matches exactly how the fixture was
already left after every one of its prior uses in November, so no new state was introduced; there is
no unlock/revert action available in the UI (only "In PropStack öffnen" under Weitere Aktionen).

**Net result:** the setting fix is proven live. The acceptance test itself (a real deal producing a
real finalised invoice) is still not proven, because no real deal is currently in a ready-to-invoice
state -- same blocker shape as item #1's filing test. Needs either a genuinely new real deal to reach
"Freigegeben" naturally, or Fabian's go-ahead to use a specific real deal for this one-time proof.
