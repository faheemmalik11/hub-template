# 2026-11-30, QUESTION, payment terms on buyer invoices (3.3)

Answered, working as intended: `create_deal_invoices()` already splits this correctly -- buyer due date is
`invoice_date + invoice_settings.buyer_payment_term_days` (live value 7), seller due date is the
property's own `payment_due_date`. Checked for buyer invoices with a due date not matching this
rule, so Fabian could correct them: zero buyer-side outgoing invoices exist in the Hub at all, so
there is nothing to correct there. If he means invoices created directly in Lexware outside the
Hub, that's outside what this database can show.
Source: .dev/client/conversation/2026-11-30-1653-client.md
Status: done
