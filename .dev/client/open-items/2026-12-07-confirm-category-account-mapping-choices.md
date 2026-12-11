# 2026-12-07, QUESTION, confirm category_account_mapping choices

Follow-up from filling `.dev/client/open-items/2026-12-03-load-lexware-posting-categories-category-account-mapping.md`.
Two things need Ayla's or the client's own confirmation, not a guess:

1. **PROPERTY (Objektkosten) and COACHING have no account mapped at all.** Neither has a clean
   match anywhere in the 66-account chart-of-accounts PDF. Need to know which account(s) these
   should book to, or whether they're meant to fall through to the OTHER catch-all (6300) instead.
2. **Five categories (OFFICE, STAFF, VEHICLES, MARKETING, SOFTWARE) each picked one primary
   account out of several plausible related ones**, since the schema allows exactly one account
   per category per company: OFFICE -> 6815 (Bürobedarf, not 6310/6325/6330/6800/6805), STAFF ->
   6020 (Gehälter, not 6130/6668/6821), VEHICLES -> 6500 (Fahrzeugkosten, not 6520/6530/6540/
   6550/6560), MARKETING -> 6600 (Werbekosten, not 6605/6610), SOFTWARE -> 6837 (Lizenzen und
   Konzessionen -- no dedicated software account exists in this chart at all). Confirm these are
   the right picks, or say which account should actually be used per category.

Source: this session's own work filling category_account_mapping, 7 Dec 2026.
Status: new

Fabian, 9 Dec 2026 (see `.dev/client/conversation/2026-12-09-1045-client.md`): stated "all ten
categories have an account." Verified live against `category_account_mapping`: true -- all 10 rows
now carry a real `account_number`. PROPERTY and COACHING (question 1 above) were filled in later on
7 Dec itself, after this file was first written: `5900 Fremdleistungen` and `4200 Erlöse`
respectively, both explicitly marked provisional per Fabian's own 7 Dec note and not yet confirmed
(`confirmed_at`/`confirmed_by` both still `null`, same as several of the question-2 picks: 6815,
6837).

Status: still `new` -- "an account exists" and "the account is confirmed" are separate questions.
Only the first is answered. The five question-2 picks and the two provisional 7 Dec additions all
still await the bookkeeper's (Ayla's) or the client's explicit confirmation.

11 Dec 2026: the "no dedicated software account exists" claim behind SOFTWARE -> 6837 was based
only on the shorter, categorized PDF -- the full 260-account chart (never actually opened until
today) has an unused account named exactly for this, 6495 "Wartungskosten für Hard- und Software",
but whether Lexware has tagged it with any category at all is unconfirmed (it has zero bookings, so
neither PDF shows a tag for it either way). Re-auditing all 10 rows properly, not just this one --
see `.dev/client/plans/features/category-account-mapping-reaudit.md` for the full row-by-row
findings and the verification steps still needed before a revised ask goes back to Fabian. Do not
send him anything based on the original 5 picks above until that plan's verification steps are
done.
