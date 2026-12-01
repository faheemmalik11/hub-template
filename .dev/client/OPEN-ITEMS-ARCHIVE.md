# Open Items Archive

Answered or done items from OPEN-ITEMS.md, moved here once resolved. Keeps the live file short.

## 2026-11-11, ASK, rebuild referrer settings as a stage-based choice
Resolved 2026-12-01: deployed. Partially wrong as originally written, corrected 1 Dec 2026 after
checking the live function definition directly (`pg_get_functiondef`), not just the schema files.
The settings dialog and the four `bonus_settings` columns (`referrer_tier_counts_status`,
`referrer_tier_reset`, `referrer_tier_scope`, `referrer_payout_timing`) are real, live, and
correctly valued (`notarised`/`yearly`/`per_referrer`/`invoiced`). But `referrer_bonus_tier()` --
the function that actually counts a referrer's tier -- was still running its original, much
simpler definition from `0032_referrer_bonuses.sql`. Two later schema files
(`0036_referrer_bonus_rules_configurable.sql`, `0043_referrer_bonus_stage_timing.sql`) both
contain a rewritten version of this same function that reads all four settings via
`deal_stage_reached()`, but the rewrite was never actually applied to the database, and both
rewrites had their own bug: they dropped the `not is_legacy_payout` filter 0032's live version
has (0043's committed body did keep `status <> 'cancelled'`, contrary to what this entry first
said -- see the correction note added to the plan below). Fixed on `dev` first
(`supabase/schema/0104_referrer_bonus_tier_restores_filters.sql`, commit `1e449b8`), merged into
`van-oepen`, deployed live via
`supabase/migrations/20261201140000_referrer_bonus_tier_restores_filters.sql`. `pg_get_functiondef`
confirmed before (0032's original body) and after (settings-driven, stage-based, both filters
restored) deployment. Rollback-safe transaction test confirmed a legacy-payout row and a
cancelled-status row both correctly do not advance a referrer's tier. `bonus_settings` values and
`bonuses.suggest_referrer` left untouched; full detail in
`.dev/client/plans/features/referrer-bonus-tier-stage-settings.md`'s `Testing` section.
Source: .dev/client/history/sessions/2026-11/2026-11-11-briefing-review-and-cleanup.md,
.dev/client/conversation/2026-11-30-1653-client.md,
.dev/client/conversation/2026-12-01-1205-client.md,
.dev/client/plans/features/referrer-bonus-tier-stage-settings.md
Status: done
