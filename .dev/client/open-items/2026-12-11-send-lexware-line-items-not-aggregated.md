# 2026-12-11, ASK, send real Lexware line items instead of one aggregated voucher item

Source: conversation/2026-12-11-1404-client-briefing-faheem-11dez2026.md, section 3
Status: new

The Hub sends exactly one aggregated voucher item per document, even though the pipeline already
extracts every line item (description, quantity, unit price, amount, VAT rate) into
`documents.line_items`. The 54,69 EUR Amazon invoice has three of them. Lexware's own API accepts
multiple items with different VAT rates/categories -- confirmed by Fabian testing it directly
(200 response).

Build: send the real line items from `documents.line_items` when a document has more than one, each
carrying its own amount/tax amount/VAT rate, all under the document's one category (per-item
category is explicitly a later step, not now).

This also fixes a document carrying both 7% and 19% VAT, which today is either rejected or pushed
as `unchecked` with Lexware's own entry form pulling the rate up to 19% -- a real, silent VAT
misstatement on that document today.

Acceptance: the 54,69 EUR Amazon document arrives in Lexware with three items whose amounts sum to
the document total. Acceptance item #3 in section 11.
