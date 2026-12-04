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
Status: new
