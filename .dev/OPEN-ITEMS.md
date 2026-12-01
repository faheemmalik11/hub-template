# Open Items

One entry per feature ask or question found in a client message. Status is one of: new, planned,
answered, done, deferred. Once an item is answered or done, move it to OPEN-ITEMS-ARCHIVE.md.
`deferred` stays here, it is not resolved, just deliberately not being worked on yet, with why
and what would make it relevant again, so it does not get mistaken for something still awaiting
an answer. This file is for the template's own open design questions, never a client's name or
data.

Entry shape:

## YYYY-MM-DD, ASK, short title
Source: conversation/<file>
Status: new

## YYYY-MM-DD, QUESTION, short title
Source: conversation/<file>
Status: open

## YYYY-MM-DD, ASK, short title
Source: conversation/<file>
Status: deferred
Why deferred: <the reason, and what would make it relevant again>

---

Entries below migrated 2026-11-30 from `planning/`'s numbered design files.

## 2026-11-11, QUESTION, audit trail missing from the panel's feature-switch tab
Neither `updated_by` nor `change_history` appears anywhere in the panel's `hub-features-tab.tsx`
or `tenant-features.ts`. A switch can be flipped and saved with no record of who did it or when.
Status: open
Source: .dev/history/feature-catalogue/phases.md

## (unclear), QUESTION, tours and badge counts not verified against the feature-switch set
Whether guided tours and sidebar badge counts are filtered by the same resolved permission set was
flagged as a known edge case to handle, and Phase 3's own checklist leaves it unverified either
way.
Status: open
Source: .dev/history/feature-catalogue/phases.md, .dev/history/feature-catalogue/hub-changes.md

## 2026-11-11, QUESTION, the other Hubs still need the permission model ported
Three of six Hubs do not carry the `current_permissions()` model yet, which is a prerequisite for
switching features off on them at all.
Status: open
Source: .dev/history/feature-catalogue/phases.md

## 2026-09-18, ASK, client tables need their own numbered schema range
Every established client grows tables the shared schema doesn't have. Without a reserved range
(`supabase/schema/9000_<client>_*.sql`), the first client who needs one forks the schema.
Status: open
Source: .dev/history/multi-client-scaling/schema-at-scale.md

## 2026-09-18, ASK, pick one home for line items and taxes
`documents.line_items`/`documents.tax` (jsonb) and `document_line_items`/`document_taxes`
(tables) hold the same facts in two places. Needs a decision to keep one and delete the other.
Status: open
Source: .dev/history/multi-client-scaling/schema-at-scale.md

## 2026-09-18, ASK, no drift check between a client's live database and the baseline
Nothing currently compares a client's live schema against the generated baseline to catch drift
early. Flagged as worth having before there are ten clients rather than after.
Status: open
Source: .dev/history/multi-client-scaling/schema-at-scale.md

## 2026-09-18, ASK, partial indexes on colder soft-deleted tables
14 hot tables have partial indexes (`where deleted_at is null`); colder ones don't. Fine while
small, worth revisiting once a client's supplier list (etc.) gets long.
Status: open
Source: .dev/history/multi-client-scaling/schema-at-scale.md

## 2026-11-23, QUESTION, no compile-time guard against a column rename breaking an Edge Function
Every Edge Function calls `supabase-js` with raw strings, and the generated `Database` type
covers only 7 of 65 tables, so a column renamed in `supabase/schema/` but not in an Edge Function
compiles clean and only fails at request time in production — this already happened once (the
`provider_*` rename). Needs a decision: extend generated type coverage, or accept the risk and
rely on grep-before-rename discipline.
Status: open
Source: .dev/history/pluggable-engine/findings.md

## 2026-11-23, ASK, workflow-status i18n keys never followed the English rename
Both locale files still use the pre-rename German key names (`eingegangen`, `in_pruefung`, etc.)
instead of the English `workflow_status` enum values the code now expects, so every workflow
status badge renders the raw key instead of a translated label. About 30-40 key renames across
both files, scoped but deliberately not yet done.
Status: open
Source: .dev/history/pluggable-engine/findings.md

## 2026-11-23, ASK, BanksapiState type still named after the vendor
`src/components/bank/banksapi-state.ts`'s `BanksapiState` type, function and its one importer all
still name the vendor, for what is really a generic three-state connection badge. Last item open
in Phase E of the pluggable-engine work.
Status: open
Source: .dev/history/pluggable-engine/phases.md

## 2026-11-23, QUESTION, resolve bank-sync's locale parser from tenant config, not a hardcoded default
`normalize.ts`/`format.ts` call `createLocaleParser` but always with the hardcoded
`DEFAULT_LOCALE_SETTINGS` constant, never with `tenantLocaleSettings()`. Wiring is open (Phase G).
Status: open
Source: .dev/history/pluggable-engine/phases.md

## 2026-11-23, ASK, bank-sync itself still calls getBanksapi() directly, not through the resolver
Flagged explicitly as large and high-risk, a separate future phase on its own: `bank-sync.ts`'s
account/transaction logic operates throughout on BANKSapi-specific shapes, not the generic
adapter interface. Migrating it means rewriting most of the function body, not swapping an
import — deliberately not bundled with the smaller Phase G work.
Status: open
Source: .dev/history/pluggable-engine/phases.md

## 2026-11-23, QUESTION, transaction dedup is now global across accounts instead of per-account
A known, accepted residual risk from the Phase C2 redesign: if `provider_hash` ever collides
across two different accounts, the second would silently fail to insert. No evidence this happens;
not proven it can't.
Status: open
Source: .dev/history/pluggable-engine/phases.md

## 2026-11-30, ASK, 8 files under docs/ (now .dev/plans/) still name the old source Hub's project ref in text
They run nothing, but should be struck the next time one of those files is edited; never paste a
host back into code.
Status: open
Source: CLAUDE.md's own "four rules" section
