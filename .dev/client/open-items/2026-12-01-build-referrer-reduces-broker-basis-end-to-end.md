# 2026-12-01, ASK, build referrer_reduces_broker_basis end to end

Built, unit-tested (3 new cases in `bonuses.test.ts`, all 14 passing), typechecked, linted, and
pushed, 1 Dec 2026. `suggestBonuses()` now deducts the deal's referrer bonus before either the
10% or 50% share when the setting is on. The setting itself stays `false` live, nothing changes
for anyone yet.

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
Status: deferred
Why deferred: the calculation is built and verified against synthetic data, but the real-deal
worked example Fabian asked for is still not possible until a real deal has both an active
referral and a percentage-based share at once.
