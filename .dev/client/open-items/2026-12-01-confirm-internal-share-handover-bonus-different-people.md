# 2026-12-01, ASK, confirm internal share / handover bonus payout to different people

Client's example: one person brings the lead (gets the 10%/50% share), a different person
markets the property and later gets the handover bonus. The two fields (`commission_share_user`,
`handover_bonus_user`) already allow this at the field level -- Fabian wants it confirmed that
this holds all the way through to the actual payout, not just that the fields can be set
differently. He explicitly did not ask for two people to split one internal share on the same
deal -- keep that as one field.

Checked first, 2 Dec 2026: two separate mechanisms exist, and only one of them worked before
today. `deal.acquired_by`/`deal.handled_by` already produced exactly the client's outcome (lead
owner gets the share, handler gets the handover bonus, to two different people) whenever a deal
is not "own lead" and the two fields differ -- that part needed no new work. But
`commission_share_user_external_id`/`handover_bonus_user_external_id`, the two PropStack-synced
fields Fabian actually named, were not wired into `suggestBonuses()` at all -- same "synced but
unused" gap as `referrer_tier` was before the item above. This matches what the 1 Dec PDF reply
already told Fabian (point 6: "the same wiring as point 3, not yet built").

Built and verified same as point 3, 2 Dec 2026: `bonuses.ts`'s `BonusDealFacts` gained
`commissionShareUserId`/`handoverBonusUserId`, resolved in `bonus-suggestions-card.tsx` from the
property's PropStack external ids via `app_users.crm_external_id` (the same match pattern already
used by `0049_agent_commission_report.sql`). When set, they now override who the own-lead share,
company-lead share, and handover (notary) bonus go to; 4 new unit tests added
(`bonuses.test.ts`, 18/18 passing), lint/typecheck both clean. Verified live on the local
throwaway database: setting `commission_share_user_external_id` on a test property correctly
redirected the "Share (own job)" suggestion from one fixture employee to another.

**Same limitation as the referrer_tier item above**: proven against fixture data on the
disposable local database only. Both PropStack fields are still null on every real property, same
root blocker (nobody has created the PropStack field definitions yet).
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: done
Note: verified against synthetic data only -- still blocked on the PropStack field definitions
existing before it can be exercised with real data.
