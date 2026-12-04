# D-005, 2026-09-19, locked is enforced in the database, not the screen

Decision: a trigger refuses to write `enabled = false` for a locked catalogue node (overview,
profile, team page), including through a direct PostgREST call.
Why: same reasoning as the existing `guard_super_admin_permissions()` — a client who hides the
team page can no longer put it back, so the floor has to hold even if the UI is bypassed.
Source: .dev/history/feature-catalogue/mechanism.md
