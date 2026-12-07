# 2026-11-26/2026-12-01, QUESTION, credit notes -- the "due" and "paid out" states

Fabian, 26 Nov: "Credit notes: The two separate states, 'due' and 'paid out', with the wait for
bank details in between." His 1 Dec message: "I am speaking to their tax adviser at 15:00 today.
You'll get the form, the number range and the account for the credit notes straight afterwards --
that unblocks the last piece." Credit notes stay manual until that call resolves the form/number
range/account; check whether Fabian has since sent that follow-up.
Source: .dev/client/conversation/2026-11-26-client/files/message-fabian-to-faheem-26nov2026.md,
.dev/client/conversation/2026-12-01-1205-client.md
Status: answered

Answered 2026-12-04, found in Fabian's 3 Dec message (section F.1, "Credit-note format" -- the
tax adviser's written follow-up to the 1 Dec 15:00 call): the credit-note format stays exactly as
Ayla issues it today -- without VAT there is no section 14 UStG invoice requirement at all for the
expense deduction, only that the service and provider are identifiable. The referrer's address is
mandatory on every document; the tax number is not, in the normal case (it only becomes mandatory
on the "yes, has other turnover" compliant document, per F.2 -- see task #20, already built). The
existing separate number range stays as it is and must run without gaps -- not merged into
Lexware's own continuous invoice range. This also answers one of the three judgement calls the
task #20 build flagged (its own separate `GS-<year>-<00000>` sequence was the right call, now
confirmed, not still open). The "due" / "awaiting bank details" / "paid" states are the existing
`deal_referrer_bonuses.status` lifecycle, already built (`suggested` → `awaiting_bank_details` →
`paid`), nothing new needed there either.
