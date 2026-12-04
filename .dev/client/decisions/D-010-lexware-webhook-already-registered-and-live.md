# D-010, 2026-11-30, Lexware payment/cancellation webhook already registered and live

Decision: the Lexware payment/cancellation webhook is already registered and live on van Oepen's
real account; nothing needed building for van Oepen itself.
Why: Lexware's own developer docs site (developers.lexware.io) gave two contradictory shapes for
the event-subscriptions POST body across two separate reads (singular `eventType` string vs
plural `eventTypes` array, with different example event names) -- it is JS-rendered and almost
certainly being summarised by a model that fabricates plausible JSON rather than reading real
content, so neither was trusted. Checked the live account directly instead, via a temporary
read-only Edge Function (deployed, invoked once, deleted): `GET /v1/event-subscriptions` on the
real Lexware account returned all three needed subscriptions (`payment.changed`,
`voucher.changed`, `voucher.deleted`) already active, created 25 Nov 2026, pointing at the correct
`lexoffice-webhook` function URL, with `organizationId` matching the account. This settles the
real shape too: the response wraps its array in `content`, not bare, and `eventType` is a single
string (the first doc read happened to be right; the second was the fabricated one). Nobody had
updated OPEN-ITEMS.md to reflect that this had already been done outside the Hub's own code.
A generic, idempotent `lexoffice-webhook-register` Edge Function was still built and deployed (on
`dev`, merged into this branch) using the now-verified shape, for the next client this template is
cloned/branched for -- not invoked against van Oepen beyond the read-only diagnostic, since
nothing here needs registering again.
Source: live Lexware API, verified 30 Nov 2026.
