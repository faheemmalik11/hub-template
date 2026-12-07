# 2026-12-01, ASK, cost the tier-year anchor change (referral date, not notary date)

Client's answer reverses the 17 Nov agreement: a referral's calendar year is decided by the
referral date (Datum der Empfehlung), not the notary date. Checked the live code first, not
assumed: `referrer_bonus_tier(p_referrer_customer_id, p_earned_on)` already takes a year-anchor
date, but `earned_on` is forced to the deal's `notarised_on` by a trigger
(`0073_referrer_bonus_earned_on_from_the_deal.sql`) -- there is no "referral date" field
anywhere, Hub or PropStack, to switch it to. This is new work, not a setting to flip. Do not
build -- cost it. Fabian's three questions to answer: can PropStack hold a new date custom field
for this; what happens to the 13 already-imported historical referrals with no referral date on
record (his proposal: fall back to notary date for imports, referral date only from January --
flag if this is a problem); does the tier counter need both dates stored, or the referral date
alone.
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: done

Superseded by the client's own approval, not by a cost sent back to Fabian: the 3 Dec message
(section A.3/B) answered all three questions directly and said "Build it," skipping the costing
step this item asked for. Built and deployed 4 Dec 2026: `referral_first_contact_on` added to the
PropStack sync (`supabase/schema/0107_referral_first_contact_on.sql`,
`src/lib/crm/propstack.ts`, `supabase/functions/_shared/propstack.ts`), and
`referrer_bonus_tier()`'s year anchor switched from the deal's `notarised_on` to this new date
(`supabase/schema/0108_referrer_bonus_earned_on_referral_date.sql`). Per the client's own
transition rule: historical cases keep running on the notary date, the referral date applies only
from 1 January 2027, and the 13 legacy payouts are untouched either way.
