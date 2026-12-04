# 2026-11-30, ASK, confirm the outgoing-invoice two-stage accounting check is built and switchable

Confirmed live: `invoice_settings.require_accounting_check` (default false, switchable) holds the
auto-push-to-Lexware trigger until `outgoing_invoices.accounting_checked_at` is set by a human,
then a second trigger fires the push. Matches "a check by accounting between creation and
Lexware... switched off later" exactly. Live value is `true`, matching Fabian's own confirmation
that it's on.
Source: .dev/client/conversation/2026-11-30-1653-client.md
Status: done
