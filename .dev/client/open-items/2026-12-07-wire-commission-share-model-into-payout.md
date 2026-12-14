# 2026-12-07, ASK, wire commission_share_model into the payout calculation

Source: K.4 from Fabian's 3 Dec section K ("wiring the other 4 PropStack fields to payout").
Status: done

Checked properly before building, not assumed: of the four CRM-sourced fields K.4 names, three
were already wired, not zero. `commissionShareUserId` and `handoverBonusUserId` already override
the bonus recipient (`src/components/commission/bonus-suggestions-card.tsx` ->
`suggestBonuses()`), and `referrer_tier_from_crm` already overrides the Hub's own tier calculation
(`src/components/commission/deal-referrer-bonus-card.tsx`, confirmed it actually feeds the created
bonus's amount, not just displayed). Only `commission_share_model` was genuinely unwired.

Scoped narrowly to this one field, not the larger architecture
`.dev/client/plans/features/propstack-seven-fields.md` section 4 originally proposed (a
`deals`-level resolution with a `commission_share_source` cutover column, plus extending
CRM-change-detection to these fields) -- that stays documented there as deferred, not built.

Built in `src/kit/lib/commission/bonuses.ts`: `commissionShareModel` now picks which of the two
existing payout formulas applies (`fifty_percent_after_costs` = the own_job_share math,
`ten_percent_no_cost_deduction` = the company_lead_share math), instead of deriving the choice
purely from `ownLead`/whether `acquiredBy` differs from the handler. Falls back to the exact prior
derivation when the field is null, so no existing deal's suggestion changes -- every real deal has
this field `null` today, confirmed live, since the field was only made enterable in PropStack
today too (see the sibling open item on that).

The `notary` (handover) bonus's gating stays independent of this field on purpose, per
Fabian's own message: handover_bonus_user and commission_share_user/model are two separate CRM
fields for two separate bonus types, not one derivation.

A real issue was found and corrected during independent review, not after shipping: the company-lead
recipient fallback (`leadShareRecipient`) only ever fell back to `acquiredBy`, never `handledBy`.
Before this change that was safe, because the branch only fired when `acquiredBy` was already
known non-null. The CRM override makes the branch reachable with `acquiredBy` empty (a real,
clearable field in the UI), which would have left a deal stuck "waiting for a broker" forever even
with `handled_by` populated. Fixed: falls back through `acquiredBy` then `handler`
(`handledBy ?? acquiredBy`), with a regression test.

Tested three ways: 23 unit tests (`bonuses.test.ts`, 5 new, including that exact edge case),
lint and typecheck clean, and live in the browser against a real deal (notarised, property
CRM-5609605) with a temporary test value written directly to the property's
`commission_share_model`/`commission_share_user_external_id` -- confirmed a "Share (company lead)"
bonus appeared for the correct recipient that would **not** have appeared before this change (the
deal's `handled_by` and `acquired_by` are the same person, so the old derivation never produced a
share bonus for it at all). Test value and the `bonuses.suggest` feature flag (briefly switched on
for this test, per the documented precedent of doing so only for a live test and switching it back
off immediately after, Fabian's own 18 Nov question confirms this is the expected pattern) both
reverted immediately after, confirmed live.

Committed on `dev` first (`3069afd`), merged into `van-oepen` (`2d79077`) -- generic
commission-calculation code in `src/kit/`, not van-Oepen-specific, per this repo's rule 4.

Built the same day, not left for later: an empty `commission_share_user` now suppresses the share
bonus entirely once a property is CRM-driven (`commissionShareModel` set), instead of falling back
to deriving a recipient from `handled_by`/`acquired_by` -- exactly Fabian's own 23 Nov answer, "An
empty field means no share; the Betreuer does not step in." A deal with no CRM signal at all
(`commissionShareModel` still null) is unaffected, same backward-compatible pattern as the rest of
this field. The `notary` (handover) bonus stays unaffected too, confirmed by a dedicated test --
it's a separate CRM field for a separate bonus type.

Tested the same three ways: 4 new unit tests (27 total in `bonuses.test.ts`, including a
dedicated handover-unaffected test and a no-CRM-signal-unchanged test), lint and typecheck clean,
and live in the browser against the same real deal (property CRM-5609605,
`commission_share_model: "ten_percent_no_cost_deduction"`, `commission_share_user_external_id:
null`): "Bonuses for this sale" showed exactly 1 bonus (Handover, €500.00, Joana Rose) -- no Share
bonus, confirming the suppression works end to end. Test value and the `bonuses.suggest` flag
reverted immediately after, confirmed live.

Committed on `dev` (`5c5c97e`), merged into `van-oepen` (`476542b`).
