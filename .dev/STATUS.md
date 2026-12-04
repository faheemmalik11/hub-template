# Status

What's true right now. Read in full at every session start, so it has to stay short: overwrite
this file each session rather than appending to it. Session-by-session history lives in
`status/`, one dated file per session, see `status/README.md`, consulted only when searching old
history. Verify against the actual code before relying on any line here.

Last updated: 2026-11-30, migrated from `planning/`'s numbered design files (archived in full,
organized by topic, at `.dev/history/`).

## Implemented
- Feature-switch mechanism (Phase 1): `feature_settings`, the recursive `live_features()` clause,
  `current_permissions()`, `feature_tree()`, the locked-feature trigger `guard_locked_feature()`.
  Confirmed live on van Oepen's branch: switching a module off took effect immediately, no deploy.
- The catalogue (Phase 2): module/page rows, parent links, grants, the locked list in
  `supabase/catalogue.sql`. The key list lives in `src/config/permissions.ts`.
- The Hub reads the switches (Phase 3): every nav entry carries a `permission:` key, one path
  guard in `AppShell` (not a guard per route), the two-message distinction between "not entitled"
  and "no access."
- The admin panel's feature-switch tab (Phase 4), in the separate `book-keeping`/`admin-ui` repo:
  reads a tenant's real catalogue as a checkbox tree, saves per key, a locked key is rejected
  server-side. Missing: who-changed-it history (`updated_by`/`change_history` not surfaced there).
- One config folder (Phase 7): `src/config/` holds tables, edge-functions, buckets, routes,
  permissions, brand, env, seed, team names. `supabase/functions/_shared/tables.ts` is the
  hand-kept Deno twin.
- Single generated migration baseline (Phase 7): `supabase/migrations/00000000000000_schema.sql`,
  confirmed against a live client project, table/function/view names matching exactly.
- A client can be a long-lived branch of this repo instead of a separate cloned repo (decided
  2026-11-06, van Oepen is the first and only one so far). See the `client-branches` skill.
- Pluggable-engine work (tenant-config-driven locale/tax/vendor, instead of hardcoded German
  formatting and env-var vendor switches): config accessor functions, `ILocaleParser`,
  `TaxBreakdown` types, `IBankingAdapter`/`ICardAdapter` interfaces and their two concrete
  adapters all exist and typecheck. `bank-connect`/`bank-disconnect`/`payment-initiate`/
  `payment-callback` now call through `resolveBankingAdapter()` instead of the vendor client
  directly. Detail: `.dev/history/pluggable-engine/`.
- The `provider_*` rename (replacing vendor-prefixed `banksapi_*` column names) is finished across
  all six Edge Functions plus `bank-sync.ts`'s dedup logic, redesigned around the constraints that
  actually exist rather than ones that didn't. Verified by running `bank-sync` three times against
  the mock provider with zero duplicate transactions.

## In progress
- Phase 6 (letting a client's one-off need become a catalogue section) has no "done" state by
  design — it continues as new client needs come up.
- Pluggable-engine Phase D (wiring `TaxBreakdown` into extraction and the UI) and Phase G (closing
  the loop so the adapters/resolver are actually called everywhere, especially `bank-sync.ts`
  itself) are both open, see OPEN-ITEMS.md.
- `docs/` → `.dev/plans/` conversion (67 feature files) done in this same pass; each file kept its
  own existing structure rather than being forced into a different template, since they were
  already concrete and verifiable.

## Known issues
- A first per-client feature-portability audit exists (`.dev/history/feature-portability-audit-1/`)
  surveying one real client Hub against the template: 9 generic features missing and portable
  as-is, 2 generic concepts needing real design work before porting, 3 that stay client-specific,
  plus one small onboarding-tour gap and a confirmed no-gap list. Not yet acted on; it's a menu of
  future work, not a blocker.
- Driving the navigation itself from the catalogue (removing the last hand-written menu file per
  Hub) is explicitly named as the next step after this phase of work, and is not started.
- Permission model not yet ported to three of the six Hubs this template's lineage covers.
- See OPEN-ITEMS.md for the longer list of specific, scoped gaps (i18n key rename, a vendor-named
  type, the dedup global-vs-per-account risk, the compile-time guard question, etc.).

## Who and what
See `.dev/history/feature-catalogue/` for the full design reasoning behind the feature-switch
mechanism, and `.dev/history/pluggable-engine/` for the multi-vendor/multi-locale work. Client
branches (van Oepen and any future one) keep their own engagement-specific status at
`.dev/client/STATUS.md` inside their own worktree — never here.
