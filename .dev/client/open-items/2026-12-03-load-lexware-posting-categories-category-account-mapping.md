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
Status: new
