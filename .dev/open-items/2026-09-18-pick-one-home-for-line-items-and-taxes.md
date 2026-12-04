# 2026-09-18, ASK, pick one home for line items and taxes

`documents.line_items`/`documents.tax` (jsonb) and `document_line_items`/`document_taxes`
(tables) hold the same facts in two places. Needs a decision to keep one and delete the other.
Status: open
Source: .dev/history/multi-client-scaling/schema-at-scale.md
