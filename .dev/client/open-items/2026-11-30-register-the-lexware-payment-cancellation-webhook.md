# 2026-11-30, ASK, register the Lexware payment/cancellation webhook

Already done. Checked the live Lexware account directly (`GET /v1/event-subscriptions`, via a
temporary read-only Edge Function, deployed/invoked/deleted): all three subscriptions
(`payment.changed`, `voucher.changed`, `voucher.deleted`) are active, created 25 Nov 2026,
pointing at the correct `lexoffice-webhook` callback URL -- registered outside this codebase
(nothing here calls `POST /v1/event-subscriptions`), which is why the earlier note above said it
was still missing. A generic, idempotent `lexoffice-webhook-register` Edge Function was still
built and deployed for the next client, see DECISIONS.md (D-010). Paid status already arrives live, not
only on the 15-minute poll.
Source: .dev/client/conversation/2026-11-30-1653-client.md
Status: done
