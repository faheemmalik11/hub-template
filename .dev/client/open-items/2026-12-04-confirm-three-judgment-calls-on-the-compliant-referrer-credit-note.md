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

Answered by Fabian, 7 Dec 2026 (see `.dev/client/conversation/2026-12-07-1942-client.md`):

1. **Sequential number.** No separate range -- the bookkeeper's existing credit-note range
   continues without gaps. Start `referrer_credit_note_number_seq` at her next number, not 1, and
   keep her existing format. Fabian will pull her last issued number from Lexware himself and
   send it; do not ask the client. Implementation blocked on that number only.
2. **Net or gross.** Build it net, not gross -- this client has full input-tax deduction, so the
   cost to them is identical either way, and treating the tier as gross would silently cut 19%
   off a VAT-registered referrer's payout versus a private one at the same tier. **Confirmed by
   the tax adviser, 8 Dec 2026** (see `.dev/client/conversation/2026-12-08-1617-client.md`):
   exactly this reasoning -- they reclaim the VAT through the advance return, so the referrer ends
   up with the same net amount either way. No longer pending; the net build from 7 Dec stands
   unchanged.
3. **VAT rate.** 19% from `invoice_settings.default_vat_rate` is correct and stays -- this path
   only applies to domestic-individual referrers, not small-business.

Net/gross built and applied live, 7 Dec 2026: new migration
`20261207130000_referrer_credit_note_amount_is_net.sql` /
`supabase/schema/0114_referrer_credit_note_amount_is_net.sql`, `create_referrer_credit_note`
now treats the configured `bonus_settings` tier amount as net and adds VAT on top for the gross
total (`v_amount_net := v_bonus.amount; v_amount_gross := round(v_amount_net * (1 +
v_vat_rate/100), 2)`), matching the same net->gross convention as
`grossFromNetCents` in `src/kit/lib/commission/calculate.ts`. Built on `dev`, merged into
`van-oepen`, applied to production (`supabase db push`, confirmed via the push's own success
output). No real financial records were affected by the old math -- the only existing
`referral_credit` rows in production are Nov-10 test/seed data (`GS-2026-PROD-TEST`), predating
this feature. Flat "no other business turnover" document branch and all validation untouched.

Status: answered and built. Only remaining blocker: the bookkeeper's next sequence number, still
owed by Fabian (he's pulling it from Lexware himself) before
`referrer_credit_note_number_seq` can be set to start there instead of 1.

Note, 8 Dec 2026: Fabian also confirmed the Lexware account the credit note books to on his end
(5900 Fremdleistungen, category "Freelancer/Freie Mitarbeiter") -- checked, this was never wired
into any code or config here (searched both repos, zero hits for "5900"/"Fremdleistungen"): the
credit note deliberately never syncs to Lexware at all (judgment call #1 above), so this account
is purely informational for whoever books it by hand, nothing for the Hub to change. No action
needed on our side.

Also, 8 Dec 2026: Fabian relayed the tax adviser's signed-declaration form (private
person/small-business-§19/standard-taxation, plus tax number and an ongoing duty to report
changes) -- for awareness only, nothing to build now. Confirms the yes/no VAT question already
built is still correct (the first two options behave identically for this decision), and
strengthens the case for the already-deferred
[[2026-12-03-mandatory-referrer-turnover-question-before-payout]] (moving the question onto the
referrer contact after go-live): carrying the answer forward is backed by the referrer's own
contractual duty to report changes, not just convenience.
