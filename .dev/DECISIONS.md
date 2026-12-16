# Decisions

Index only. Each decision is its own file in `decisions/`, see `decisions/README.md` for the
shape and the rule against editing one in place. This table is derived from those files, keep it
in sync when adding or superseding one, don't let it drift. This index, and the files it points
to, are for the template's own generic decisions, never a client's name or data, per CLAUDE.md's
hard rule.

| ID | Title | Status | Date | Area |
|---|---|---|---|---|
| [D-001](decisions/D-001-extend-permission-catalogue-not-second-table.md) | Extend the existing permission catalogue, not a second table | active | 2026-09-17 | Permissions |
| [D-002](decisions/D-002-no-tenant-id-anywhere.md) | No tenant_id anywhere | active | 2026-09-17 | Multi-tenancy |
| [D-003](decisions/D-003-defaults-in-catalogue-choices-in-own-table.md) | Defaults in the catalogue, choices in their own table | active | 2026-09-17 | Permissions |
| [D-004](decisions/D-004-one-key-per-capability-four-levels.md) | One key per capability, four levels | active | 2026-09-17 | Permissions |
| [D-005](decisions/D-005-locked-enforced-in-database-not-screen.md) | Locked is enforced in the database, not the screen | active | 2026-09-19 | Permissions, Security |
| [D-006](decisions/D-006-client-can-be-a-branch-not-only-a-clone.md) | A client can be a branch of this repository, not only a clone | active | 2026-11-06 | Branching model |
| [D-007](decisions/D-007-templates-own-tracking-moves-into-dev.md) | This template's own tracking moves into .dev/ | active | 2026-11-30 | Dev tracking |
| [D-008](decisions/D-008-e2e-tool-for-tier-b-deferred.md) | Which e2e/browser-automation tool to adopt for Tier B is deferred | open | 2026-12-17 | Testing |
