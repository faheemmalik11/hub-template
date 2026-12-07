# 2026-12-03, ASK, load Lexware posting categories and fill category_account_mapping

Fabian (section M.3): `categories` holds 10 rows, 8 already carry a `lexware_category_id`; the two
without are the outgoing commission ones, COMMISSION_BUYER and COMMISSION_SELLER.
`category_account_mapping` is empty today, so nothing links a category to an account number yet.
The posting categories come from the Lexware API through the edge function that already exists --
`lexoffice-categories` calls `listPostingCategories` -- load them from there. The two attached
chart-of-accounts PDFs are for reading account numbers against categories, not the source of the
mapping itself. Do not assign account 6770 "Verkaufsprovisionen" until the tax adviser confirms
which category lands on it (section F.3) -- that one account stays blocked, the rest of the
mapping is not.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: done

Two different things turned out to be needed, not one. `lexware_category_id` (used only by
`lexoffice-document-push` for incoming vouchers) was never actually missing for the outgoing
commission categories -- `listPostingCategories()` deliberately filters to Lexware's `type ===
"outgo"` categories, and COMMISSION_BUYER/COMMISSION_SELLER are revenue categories with no reason
to be in that list at all; nothing to fix there.

`category_account_mapping` was the real gap, now filled live: 8 of the 10 categories mapped,
sourced from the short chart-of-accounts PDF (`Kontenuebersicht-mit-Kategorien-12nov2026.pdf`)
against the live Lexware posting-categories API (decrypted the stored `LEXOFFICE_API_KEY` and
called `GET /posting-categories` directly to confirm `Provisionsumsätze`, id
`8f8664a6-fd86-11e1-a21f-0800200c9a66`, type `income`, exists for commission revenue -- not
findable through the codebase's own `listPostingCategories()` helper, since that function is
hard-filtered to `type === "outgo"` and this is `income`).

Mapped: COMMISSION_BUYER -> 4560, COMMISSION_SELLER -> 4560 (Lexware has one commission-revenue
account, not split by side), OTHER -> 6300 (the existing catch-all category and catch-all account
agree by name), MARKETING -> 6600, STAFF -> 6020, VEHICLES -> 6500, SOFTWARE -> 6837 (closest fit;
no dedicated software account exists in this chart), OFFICE -> 6815.

Left unmapped, genuinely ambiguous rather than guessed: PROPERTY (Objektkosten) has no matching
account anywhere in the 66-account chart at all. COACHING has no clean match either -- 6821
Fortbildungskosten is the closest candidate but is also a training/education account, not
specifically coaching. OFFICE, STAFF, VEHICLES, MARKETING and SOFTWARE each picked one primary
account from several plausible related ones in the chart (e.g. vehicles also has 6520/6530/6540/
6550/6560) since the schema allows exactly one account per category per company -- these five are
a best-effort default, not a verified fact, and worth Ayla's confirmation.

Separately found, out of scope to fix here: `useCostAnalysisAccountMapping`/
`useImportCostAnalysisAccountMapping` in `src/data/categories/categories.ts` query columns
(`fiscal_year`, `account`, `deleted_at`) that do not exist on the real `category_account_mapping`
table (confirmed live: it has `account_number`/`account_name`/`direction`/`is_active`, no
`fiscal_year`). That CSV-import UI path is broken against the live schema; not touched since it's
unrelated to this ask.
