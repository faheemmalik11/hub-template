# 2026-12-01, ASK, build referrer_reduces_broker_basis end to end

Built, unit-tested (3 new cases in `bonuses.test.ts`, all 14 passing), typechecked, linted, and
pushed, 1 Dec 2026. `suggestBonuses()` now deducts the deal's referrer bonus before either the
10% or 50% share when the setting is on. `bonus_settings.referrer_reduces_broker_basis` was
switched on live 4-7 Dec 2026 (confirmed live, 7 Dec: `true`), per Fabian's own 3 Dec instruction
-- superseding the "stays false" line above.

Verified end-to-end on a local, throwaway test database, 2 Dec 2026: a synthetic deal (€300,000
purchase price, 3% seller fee, €9,000 net commission, €1,500 fixed office fee, 50% own-job share,
a €2,000 referrer bonus fixture) produces the correct deduction once the "take the referrer fee
off first" setting is switched on in that local Bonus rules panel -- breakdown shows Net
commission €9,000.00, Referrer fee -€2,000.00, Costs -€0.00, Fixed office fee -€1,500.00, Share
50%, Your bonus €2,750.00, matching (9000-2000-1500)*50%=2750 exactly. This confirms the
calculation logic is correct, but it is not the real-deal example Fabian asked for -- it used
fixture data on a local database the client has never touched, nothing in the live van Oepen
database or in Lexware. The actual limitation stands as it did on 1 Dec: checked all 12 real
referrer deals directly, none has a scenario where the percentage share actually applies (no
broker assigned, or the same person on both sides of the lead). Still owed once a real deal
exercises both conditions at once, or a decision from Fabian that the synthetic verification is
enough to go live without one. Full detail: `.dev/client/plans/features/referrer-reduces-broker-basis.md`.
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: done

Worked example delivered 7 Dec 2026, per Fabian's own instruction that day: "Build it with sample
numbers, today. Do not wait for a real deal... Invent a case that exercises both: a sale with a
referrer on the second tier and an agent on the 50% model." Built live, on the real van Oepen Hub
(not a separate throwaway database this time), using the Hub's own sanctioned practice/demo mode
(`Onboarding practice > Record a sale and its commission`, which isolates demo rows from real
bookkeeping) -- a real practice deal with purchase price €300,000, 3% buyer-side commission (net
€9,000), own lead = true (50% model), and a real `deal_referrer_bonuses` row at tier 2 (€1,500,
the live `bonus_settings.referrer_tier2_amount`). Screenshotted the live "Bonuses for this sale"
card on `/commission-deals/<id>`:

The Hub's own card labels this line "Net commission" (it is net of the 19% VAT shown separately
on the deal's own Commission calculation card, gross €10,710.00) -- the chain below is written in
Fabian's own words from his 7 Dec ask ("Gross commission, Referrer fee deducted, Costs and the
1,500 personnel flat rate deducted, Agent's share"), with that same €9,000.00 figure under his own
label, since that is the figure his own deduction chain actually runs on and the only one that
reconciles to the real result below -- not the €10,710.00 VAT-inclusive figure, which would not:

| Line | Amount |
|---|---|
| **Gross commission** | €9,000.00 |
| Referrer fee deducted | -€1,500.00 |
| Costs and the 1,500 personnel flat rate deducted | -€1,500.00 |
| **Agent's share (Joana Rose)** | **€3,000.00** |

Matches exactly: (9000 - 1500 - 1500) * 50% = 3000. All test state reverted immediately after the
screenshot: the practice deal and its referrer-bonus row deleted, the `bonuses.suggest` feature
flag and practice mode both switched back off. Not yet sent -- going out as part of today's
end-of-day report.
