# 2026-12-01, ASK, Lukas Schneider, about €2,000 referral

Fabian: "I am asking the client for the buyer, seller, price and date of that sale. You'll get it
as soon as it comes back."
Blocked on the client; nothing to chase on this side until Fabian sends the deal details.
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: done

Resolved 2026-12-04: Fabian sent the full data in his 3 Dec message (section C) -- property Im
Tichelbruch 12a, Isselburg; buyer Kai Kosthorst; seller Gregor Schneider; purchase price 425,000
EUR; commission-relevant price 405,000 EUR (20,000 EUR kitchen excluded); notarised 08.12.2025;
payout was a percentage of the agency commission under the old model, before the 1,000/1,500/2,000
tiers existed. Recorded live as a legacy payout, same pattern as the existing twelve
(`is_legacy_payout=true`, `tier=null`, `status='paid'`, a placeholder `deals` row with no property
link): new referrer customer "Lukas Schneider" (`d466e7b2-5ba1-4c35-b85d-3d8723c1c019`), placeholder
deal `8ca76fcb-d8fd-4b5a-aa23-0b4d867be732` (notarised_on 2025-12-08, status settled),
`deal_referrer_bonuses` row `4403a3f7-ede2-4df8-99a8-2dde7afcc55c` (earned_on 2025-12-08, correctly
derived by the trigger). Total legacy payouts now 13, confirmed live. It cannot touch the 2026 tier
count either way, per Fabian's own note, and `is_legacy_payout` rows are excluded from
`referrer_bonus_tier()`'s count regardless of year.

Open question, flagged in the row's own note and here: Fabian's figure was "roughly 2,000 euro",
not exact -- recorded as 2000.00 EUR as a placeholder. Needs his exact figure to correct if it
turns out to differ.
