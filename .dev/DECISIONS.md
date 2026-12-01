# Decisions

Append only. A choice that was made and why, so it does not get re-litigated or quietly
contradicted in a later session. Not for feature status, that is STATUS.md, and not for client
asks, that is OPEN-ITEMS.md. This file is for the template's own generic decisions — never a
client's name or data, per CLAUDE.md's hard rule.

Entry shape:

## YYYY-MM-DD, short decision title
Decision: what was chosen.
Why: the reason, including what was ruled out and why.
Supersedes: <earlier decision title>, only if this replaces one.

---

Entries below migrated 2026-11-30 from `planning/`'s numbered design files (now archived in full
at `.dev/history/`, organized by topic), which this file now replaces as the standing decisions
record for the template itself.

## D-001, 2026-09-17, extend the existing permission catalogue, not a second table
Decision: the "does this client use this at all" question is answered by adding columns
(`parent_key`, `kind`, `default_enabled`, `locked`) to the existing `permissions` catalogue and
resolving it inside `current_permissions()`, not a parallel feature table.
Why: a second table would mean two trees that must agree, two seeds, two screens, and every RLS
policy taught to check both. Extending the catalogue makes enforcement free: one clause, every
consumer inherits it. A separate `page_settings` table with its own hook was the first draft and
was dropped for exactly this reason.
Source: .dev/history/feature-catalogue/decisions.md

## D-002, 2026-09-17, no tenant_id anywhere
Decision: each client gets their own Supabase project/database; no `tenant_id` column, no shared
multi-tenant schema.
Why: the database already is the client. A tenant column would guard a boundary that already
exists structurally.
Source: .dev/history/feature-catalogue/decisions.md

## D-003, 2026-09-17, defaults in the catalogue, choices in their own table
Decision: `permissions.default_enabled` is what the product ships; `feature_settings.enabled` is
what a specific client chose. The seed script never writes `default_enabled` on conflict.
Why: lets the seed update what ships without ever overwriting a client's own choice. "Never
touched" stays distinguishable from "deliberately on."
Source: .dev/history/feature-catalogue/decisions.md

## D-004, 2026-09-17, one key per capability, four levels
Decision: a button that performs an action asks the action key it already has, never a second
key. Only a part with no action behind it gets its own section key. The tree has exactly four
levels: module, page, section, action.
Why: without this rule a capability's enforcement key and its "show this button" key drift apart,
which is the exact failure the single resolver exists to prevent.
Source: .dev/history/feature-catalogue/decisions.md

## D-005, 2026-09-19, locked is enforced in the database, not the screen
Decision: a trigger refuses to write `enabled = false` for a locked catalogue node (overview,
profile, team page), including through a direct PostgREST call.
Why: same reasoning as the existing `guard_super_admin_permissions()` — a client who hides the
team page can no longer put it back, so the floor has to hold even if the UI is bypassed.
Source: .dev/history/feature-catalogue/mechanism.md

## D-006, 2026-11-06, a client can be a branch of this repository, not only a clone
Decision: a new client (or an existing one being brought in) may be a long-lived branch of this
repository, in its own worktree, instead of a separate cloned repository. The clone model is not
retired.
Why: a cloned client's repository drifts from the template silently; a fix made in one place never
reaches the other unless carried over by hand. A branch does not drift silently — `git merge`
either brings a change over cleanly or stops and asks a person to look. Van Oepen's own
commission/bonus/CRM-sync feature set, built in a separate cloned repo and ported in by hand, is
what motivated building the branch model so that port (and the next one) is a merge, not a manual
re-implementation.
Source: .dev/history/template-setup/hub-template.md, planning/client-communication-log.md

## D-007, 2026-11-30, this template's own tracking moves into .dev/
Decision: `.dev/STATUS.md`, `.dev/DECISIONS.md`, `.dev/OPEN-ITEMS.md` replace `planning/`'s
numbered design files and `docs/`'s feature files as the template's own standing state, and
`.dev/CLIENT-POINTERS.md` replaces `planning/client-communication-log.md`. A client branch's own
tracking lives separately, under `.dev/client/` in that branch's worktree, a path this branch
never creates, specifically so merging `dev` into a client branch never collides with that
client's own status/decisions/open-items.
Why: this is a cross-project baseline (built in `/home/faheemmalik/projects/claude-guide`) meant
to apply the same way to every repo, not a one-off here. The `.dev/client/` split exists because
client branches merge `dev` in locally and often — a shared path for both the template's own
tracking and a client's own tracking would collide on every merge, mixing concerns.
Supersedes: nothing directly, but retires `planning/`'s numbered files and `docs/`'s role as the
active mechanism; both stay on disk until a human deletes them.
Source: decided in conversation with Faheem, 2026-11-30.
