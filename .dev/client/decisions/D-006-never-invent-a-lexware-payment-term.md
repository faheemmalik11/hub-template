# D-006, 2026-11-16, never invent a Lexware payment term

Decision: when no payment due date is known yet, Lexware's `paymentConditions` field is omitted
entirely rather than defaulted to a generic term.
Why: Lexware derives a due date from `paymentConditions` and defaults to 14 days when none is
given, which made it dun invoices against the briefing's own "do not dun" rule.
Source: .dev/client/history/sessions/2026-11/2026-11-16-payment-due-date-testing-and-lexware-dunning-fix.md
