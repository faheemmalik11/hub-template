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
