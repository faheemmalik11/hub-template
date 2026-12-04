# 2026-12-01, ASK, build referrer_tier resolution: Hub default, PropStack override when filled

Confirmed by the client: when `referrer_tier` (PropStack) is empty, the Hub calculates and
pre-fills the tier. When a human has set it by hand in PropStack, that value wins over the
Hub's own calculation. Reason given: individual side-agreements. Build as stated -- this is a
confirmation, not an open question.

Built and verified end-to-end, 2 Dec 2026, on the local throwaway test database (same one used
for the referrer-reduces-broker-basis check above). `deal-referrer-bonus-card.tsx` now reads
`properties.referrer_tier_from_crm` (synced from PropStack's own field, added to `DEAL_SELECT` in
`src/data/deals/deals.ts`) and uses it in place of the Hub's own `referrer_bonus_tier()` result
whenever it is not null. When the two differ, the UI shows the Hub's own calculation struck
through underneath the PropStack value in use, so nothing is silently overridden -- verified with
a local fixture (`referrer_tier_from_crm = 4` on a test property, Hub would have calculated tier
1): "PropStack sets this referral's number by hand: 4 this year, €2,000.00" with "The Hub would
otherwise calculate: ~~This would be their referral number 1 this year: €1,000.00~~" struck
through beneath it.

**The same limitation as the referrer-reduces-broker-basis item**: this is proven against a
fixture value on a disposable local database, not real PropStack data. `referrer_tier_from_crm`
is still `null` on every real property, because nobody has created the PropStack field
definitions yet (see the "build the seven PropStack fields" entry -- same root blocker).
Lint and typecheck both clean for the changed files.
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: done
Note: verified against synthetic data only -- still blocked on the PropStack field definitions
existing before it can be exercised with real data.
