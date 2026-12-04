# D-001, 2026-09-17, extend the existing permission catalogue, not a second table

Decision: the "does this client use this at all" question is answered by adding columns
(`parent_key`, `kind`, `default_enabled`, `locked`) to the existing `permissions` catalogue and
resolving it inside `current_permissions()`, not a parallel feature table.
Why: a second table would mean two trees that must agree, two seeds, two screens, and every RLS
policy taught to check both. Extending the catalogue makes enforcement free: one clause, every
consumer inherits it. A separate `page_settings` table with its own hook was the first draft and
was dropped for exactly this reason.
Source: .dev/history/feature-catalogue/decisions.md
