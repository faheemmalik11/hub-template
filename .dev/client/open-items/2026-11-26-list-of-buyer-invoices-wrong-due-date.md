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
due date on one of those isn't a Hub bug. Spot-checked one visible anomaly (RE202611-0173, 60 days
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
