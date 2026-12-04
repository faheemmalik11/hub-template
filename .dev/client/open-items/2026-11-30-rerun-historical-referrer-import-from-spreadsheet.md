# 2026-11-30, ASK, re-run the historical referrer import from the real spreadsheet

Mostly already done, one row genuinely missing. The tier-counter exclusion (`is_legacy_payout`)
is already built and correct (`supabase/schema/0032_referrer_bonuses.sql`). Checked the real
`2026_09_Ausgangsrechnungen_Tippgeber.xlsx` (the copy the user downloaded from Drive themselves,
not a stale local copy) row by row against `deal_referrer_bonuses`: 12 of the 13 Tippgeber-sheet
rows are imported correctly, matching amounts and referrer names exactly. Row `2026-03` (Lukas
Schneider, 10% of EUR19,900 = EUR1,990, "Bungalow Im Tichelbruch 12 in Isselburg") was never
imported -- the existing import migration
(`20261125150000_historical_referrer_bonuses_import.sql`) simply never covered it. Cannot import
it without more: unlike the other 12, this transaction has no matching row anywhere in the
sheet's `Rechnungen_Auftragsabschlüsse` tab, so there is no buyer/seller/price/notary date to
build the required `deals` row from (`deal_referrer_bonuses.deal_id` is `not null`). Needs Fabian
to supply the underlying deal details for that one sale.
Source: .dev/client/conversation/2026-11-30-1653-client.md
Status: open
