# 2026-12-03, ASK, mandatory referrer-turnover question before every payout

Fabian, relaying the tax adviser (section F.2): the only genuinely new business logic from the
call. Before every referrer payout, someone at van Oepen must answer whether that referrer has
other business turnover (over EUR 25,000/year, or they waived the section 19 exemption). If yes,
a full compliant credit note is required: name and address of both parties, the referrer's own
tax number (not van Oepen's), issue date and a sequential number from the existing range,
quantity/type of service plus the service date, the amount broken down by tax rate, and the word
"Gutschrift" per section 14 (4) no. 10 UStG. If no, the existing simple document stays as it is.
Add this as a required field on the referrer, with the two document forms behind it -- the system
enforces the question, the client answers it.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: done

Built on `dev` and merged here: the turnover question is now a required per-bonus answer
(`deal_referrer_bonuses.has_other_business_turnover`), enforced server-side in
`mark_referrer_bonus_paid` so a payout cannot be marked paid while it is unanswered, surfaced in
the UI as a blocking yes/no prompt (`DealReferrerBonusCard`). The "no" document is unchanged.
The "yes" document is a real compliant credit note: both parties' name/address, the referrer's
own tax number (`customers.tax_number`, new), a sequential number, the service date, and a
tax-rate breakdown, with the word "Gutschrift" in it. See
`.dev/plans/features/referrer-turnover-question.md` (shared, since the underlying rule is
generic to the referrer-bonus system, not van-Oepen-specific) for the full detail and its
`Testing` section.

Three implementation details could not be settled without guessing at tax law or at van Oepen's
own business intent, and were made as clearly-labelled, conservative placeholder choices rather
than invented -- see the new open item
`.dev/client/open-items/2026-12-04-confirm-three-judgment-calls-on-the-compliant-referrer-credit-note.md`
for what needs Fabian's/the tax adviser's confirmation before the "yes" path is switched on.

Redesign decided, 7 Dec 2026, for after go-live only (see
`.dev/client/conversation/2026-12-07-1942-client.md` point 7): the client wants the simpler flow
of asking the turnover question once, not at every payout. Move it to the referrer: asked once
when the referrer is created, stored on the contact, pre-filled at every payout so the bookkeeper
only confirms. The confirmed answer still gets written per-bonus, together with its year and the
person who confirmed it -- Fabian confirmed our per-bonus storage reasoning was right and stays,
this only changes where the default answer comes from. Not built -- after go-live, not now.
