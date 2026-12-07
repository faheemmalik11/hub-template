# 2026-12-07, QUESTION, switch on the open-items screen if nothing is missing

Fabian (3 Dec section H.1, reiterated 7 Dec): `page.open_items` has been off since 12 Nov pending
Lexware feeding it; asks whether that reason has gone now that the payment webhook is registered
and the 15-minute poll runs. His own framing: "If nothing is missing, switch it on. If something
is, tell me what and leave it off. Your call, not a question back to me." Distinct from the
already-answered/archived `2026-11-30-is-open-items-screen-switched-off.md`, which only confirmed
it was off, not whether it's now ready to turn on.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf,
.dev/client/conversation/2026-12-07-1220-client.md
Status: done

Switched on, 7 Dec 2026. Before switching it on, found the screen's own copy was wrong for this
tenant: its H1/subtitle/nav label described it as bank-reconciliation ("Bankabgleich"/"Bank
reconciliation", "Match invoices with their bank payments"), and had a Missing tab plus a
per-row "Match with payment" action -- both meaningless here since bank sync is out of scope
(D-005) and would never resolve. The actual "Invoices" list is sound without any of that: its
view (`v_open_items`, `supabase/schema/0012_views.sql`) already treats `documents.paid_at`
(Lexware's own sync) as full coverage before ever falling back to bank-match totals, so the 34
rows shown are genuinely unpaid, exactly what Fabian asked for.

Fixed generically on `dev` first (commit `55f8d2e`), merged into `van-oepen`: when
`lexoffice.document_sync` is on (`src/routes/open-items/index.tsx`), the screen now shows
"Open items"/"Offene Posten" copy describing what it actually does, and hides the Missing tab and
the match action entirely -- the same signal `InvoiceDetailPage`/`incoming-invoices` already use
to hide their own pay/match controls. Every other tenant with this flag off keeps today's
bank-reconciliation framing unchanged.

Tested: verified live as two different logged-in users (Fabian's and Faheem's own session),
in both English and German, screenshot-confirmed title/subtitle/sidebar/breadcrumb and the single
remaining tab. Confirmed via direct DOM check (not just a resized screenshot) that the match-action
text ("Zahlung zuordnen"/"Match with payment") renders nowhere on the page and the tab button count
is exactly 1 -- proves both the desktop table row and the mobile card path are hidden, not just
whichever one a screenshot happened to show. Row-click-through to the invoice detail page
re-verified unaffected.
