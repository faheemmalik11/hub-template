# 2026-12-04, QUESTION, confirm three judgment calls on the compliant referrer credit note

Follow-up from building `.dev/client/open-items/2026-12-03-mandatory-referrer-turnover-question-before-payout.md`.
Three implementation details were not specified by the tax adviser's original ask and could not
be guessed at. Conservative, clearly-labelled placeholder choices were made so the feature could
be built and tested; all three need Fabian's or the tax adviser's explicit confirmation before
`CREDIT_NOTE_CREATION_ENABLED` is ever switched on for the "yes" path:

1. **The sequential number.** Every other outgoing invoice's number comes from Lexware's own
   voucher sequence. `lexoffice-invoice-push` has a pre-existing, deliberate refusal to sync a
   referral credit note to Lexware at all (predates this feature), and Lexware's invoice template
   prints the issuing account's own tax details, not a customer-supplied one, which is backwards
   from what a Gutschrift needs. Built instead with its own dedicated sequence
   (`referrer_credit_note_number_seq`, formatted `GS-<year>-<00000>`), separate from Lexware's
   range. Does the tax adviser accept a separate, clearly-labelled range, or must it share the
   exact same continuous range as every other outgoing invoice?
2. **Is the configured bonus amount net or gross once VAT applies?** `bonus_settings`'s tier
   amounts are flat euro figures today, with no VAT in them anywhere. Built on the assumption that
   the configured figure stays the gross amount (VAT backed out of it, so a "yes" referrer's net
   share shrinks by the VAT rate) rather than VAT being added on top (which would make a "yes"
   referrer more expensive than a "no" referrer at the same tier). This is a real payout-amount
   decision, not a technical one.
3. **VAT rate.** Defaults to `invoice_settings.default_vat_rate` (19%), the same default every
   other outgoing invoice uses. Very likely correct for an ordinary domestic referral commission,
   but not confirmed for every referrer's actual situation.

Source: this session's own build, see `.dev/plans/features/referrer-turnover-question.md`'s "Open
questions" section for the full reasoning behind each.
Status: new
