# 2026-11-26/2026-12-01, ASK, list of buyer invoices created with the wrong due date

Fabian, 26 Nov: "Buyer invoices with incorrect due dates: The list of buyer invoices created with
the wrong due date. You said you would make one. Given there are only two invoices in total, this
should be quick." Still listed as open in Fabian's 1 Dec message (section G).
Source: .dev/client/conversation/2026-11-26-client/files/message-fabian-to-faheem-26nov2026.md,
.dev/client/conversation/2026-12-01-1205-client.md
Status: open

Investigated 2026-12-04, not yet resolved: checked live, both the Hub's own database and Lexware
directly (read-only). The ~80 invoices visible in Lexware's own voucher list almost all trace back
to deals bulk-imported with one identical timestamp (2026-11-25 12:47:05, no property attached) --
historical data brought in for reporting, not created live through the Hub's own push, so a wrong
due date on one of those isn't something wrong with the Hub. Spot-checked one visible anomaly (RE202611-0173, 60 days
instead of 7) -- its customer ("Franzek, Jörg") doesn't exist in the Hub's own `customers` table at
all, confirming it wasn't created via the Hub either. Only one deal in the Hub's database shows a
genuine live `invoiced` status from an organic push (created 2026-11-10), matching the one real
invoice already found for item #12 (RE202611-0174, since soft-deleted). Scanning Lexware's full
history for date anomalies is therefore the wrong approach -- the set of invoices actually created
by the Hub looks very small. Needs Fabian to name the two specific invoice numbers he means before
this can go further.
Note: waiting on Fabian to name the two invoice numbers.

Draft question for Fabian, not yet sent -- queued for end-of-day send with the other open items:
"On the buyer invoices with the wrong due date: I checked the invoice history directly, both in
our system and in Lexware. Most of what's in Lexware predates or bypasses our system entirely (a
historical bulk import, not something we created), so I can't safely tell which ones you mean by
scanning for date patterns -- that risks flagging invoices that were never touched by our due-date
logic at all. Could you send me the two invoice numbers directly? Then I can check each one
precisely."
**Confirmed still not sent as of 8 Dec** -- checked every client conversation/reply file dated
after 4 Dec through 8 Dec, zero mentions of due dates or invoice numbers either way.

Investigated further, 8 Dec 2026, this time tracing the kit's own due-date code rather than
Lexware data, verified live:

- **Current logic is correct, not buggy.** `create_deal_invoices`
  (`supabase/schema/0011_functions.sql:498-562`, the deployed version, called via
  `src/data/deals/deals.ts:426`): seller invoices (and buyer invoices when
  `invoice_settings.buyer_payment_term_days` is null) get the property's own `payment_due_date`;
  buyer invoices get `invoice_date + buyer_payment_term_days` when that setting is present.
  Confirmed live: `buyer_payment_term_days = 7` -- exactly matches Fabian's own confirmed rule
  ("Buyers: seven days. Sellers: the purchase-price due date.").
- **An earlier version WAS buggy, but it's already fixed and has been live since before Fabian
  even raised this.** The prior function (`0054_deal_crm_change_detection.sql:92-147`) gave every
  invoice -- buyer and seller alike -- the property's own `payment_due_date`, with no buyer-specific
  term at all. Migration `0094_buyer_payment_term_days.sql`, applied 2026-11-25 08:00, added the
  column and the branch that fixed this. If the two invoices Fabian means were created before
  2026-11-25, this is the likely explanation -- but it is not something that needs fixing
  today, only explaining.
- **Nothing left to investigate on our side without the invoice numbers.** Queried
  `outgoing_invoices` live for `kind = 'commission'`: exactly 2 rows exist in the whole table, and
  both are soft-deleted test data (`RE-2026-PROD-TEST`, `deleted_by: "claude-test-cleanup"`; and
  `RE202611-0174`, the same one already ruled out on 4 Dec). There is no real, live buyer invoice
  in the Hub's own database to check at all -- whatever Fabian means lives in Lexware's historical
  import or his own memory of the situation, not in anything recent.

Status: open, blocked on Fabian -- genuinely nothing further to find without the two invoice
numbers. Recommend sending the queued question above as-is, now with the added reassurance that
the due-date logic itself is already correct and has been since 25 Nov, so this is very likely
just two old invoices from before the fix.
