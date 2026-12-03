# Open Items Archive

Answered or done items from OPEN-ITEMS.md, moved here once resolved. Keeps the live file short.

## 2026-12-03, ASK, GetMyInvoices API key and vault wiring
Fabian (section G): the 1Password login for GetMyInvoices (user info@immobilien-vanoepen.de)
already works. Generate the API key inside GetMyInvoices directly (not asked of the client, none
exists yet), wire the integration from there, then tell Fabian when the key exists so he can
store it in the vault the same way as the Lexware key, rather than leaving it in a config file.
Resolved 2026-12-03: the key was generated with full access (the existing key only had "Desktop
App" permission). Adding the source then failed "Test connection" with "Invalid user agent" --
GetMyInvoices now refuses any request whose User-Agent does not name the calling account
(format G-{number}, shown on the account's own API & MCP Access page). This was a real bug in
book-keeping itself, affecting every tenant using this provider, not something specific to van
Oepen: the GetMyInvoices adapter (`src/adapters/inbound/getmyinvoices/client.py`) never set a
User-Agent at all, and the admin panel's own separate "Test connection" probe
(`admin-ui/src/lib/server/source-probe.ts`) had the identical gap, as its own independent HTTP
call. Fixed both: added `GETMYINVOICES_ACCOUNT_ID` as a required credential alongside the API key
(`manifest.py`), read and sent in the `User-Agent` header by both the real adapter and the admin
panel's probe. 4 new tests added, full `make check` clean (4269 passed), nothing else disturbed.
Committed and pushed to book-keeping's `dev` (`a44c964`), deployed by the client's own side.
Source added for van Oepen, "Test connection" passed, source saved.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf

## 2026-12-01, ASK, catch-all category 6300, with manual correction and a visible flag
Client's bookkeeper: the catch-all is account 6300 "Sonstige Ausgaben" (lands directly on an
expense account). Two requirements: she must still be able to correct the category by hand
afterwards (confirm this path exists, don't remove it); when nothing matches at all, it still
goes to 6300 but must be visibly flagged, not silent -- she needs to see which documents landed
there for lack of a match.
Resolved 2026-12-02: all three pieces confirmed live. Manual correction already worked and still
does. `apply_assignment_rules()` falls back to the existing "Sonstiges" category (already mapped
to Lexware's 6300-equivalent account) with `cost_category_source = 'catchall'`; the
invoice-detail page shows this with its own amber badge. A toggle next to Archive on the
incoming-invoices list (`src/routes/incoming-invoices/index.tsx`) narrows the list to exactly the
documents where no rule matched, so the bookkeeper can find them without opening each one.
Verified live on the `van_oepen` local test stack, never the client's production project:
confirmed both the zero-match case and, after tagging one fixture row `cost_category_source =
'catchall'` directly in the local database, the one-match case, then reverted the fixture. Built
on `dev` first (commit `9a10613`), merged into `van-oepen` clean, no conflicts. Full detail in
`.dev/client/plans/features/catchall-category-flagged.md`.
Source: .dev/client/conversation/2026-12-01-1205-client.md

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

## 2026-11-26/2026-12-01, ASK, file naming in bookkeeping
Fabian, 26 Nov/30 Nov (repeated three times): "File naming in bookkeeping: This is the last
technical item before go-live." Root cause, found 3 Dec: a pure tenant-config mismatch, not
missing code. Van Oepen's Hub `filename_settings` screen already said `code_and_amount` with
real settings; book-keeping's own pipeline config for this tenant said `naming="date_type_issuer"`
and `naming_settings_from_hub=false`, so it built a different name under a different convention
entirely and never read the Hub's own row. Confirmed via the `tenant-settings` skill's loader
that van Oepen's `tenant_settings` row (their own database) is the real effective source, not
book-keeping's admin registry alone -- the fix had to land there, not just in `tenant_config`.
Fixed in both rows (`tenant_settings` on van Oepen's own database, and the admin registry's
`tenant_config` via `admin_save_tenant_config`, never a plain update): `storage.naming` ->
`"code_and_amount"`, `storage.naming_settings_from_hub` -> `true`. Full book-keeping test suite
passed first. Verified read-only against 3 real stored documents' own facts -- computed names
match the client's real settings exactly, including dropping a missing company/property slot
rather than writing a placeholder. Every document stored from now on gets the right name.
Explicitly NOT done, and not to be built without asking Fabian first: renaming documents already
stored under the old name -- no such mechanism exists today, and it would need a decision on
what happens to anything already referencing the old name (a sent link, a copy already pushed to
Lexware). Full detail: `book-keeping/.dev/plans/features/vanopen-filename-convention-sync.md`.
Source: .dev/client/conversation/2026-11-26-client/files/message-fabian-to-faheem-26nov2026.md,
.dev/client/conversation/2026-12-01-1205-client.md
Status: done, except the already-stored-documents rename question, which stays open for Fabian
