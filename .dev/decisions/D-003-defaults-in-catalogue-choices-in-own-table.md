# D-003, 2026-09-17, defaults in the catalogue, choices in their own table

Decision: `permissions.default_enabled` is what the product ships; `feature_settings.enabled` is
what a specific client chose. The seed script never writes `default_enabled` on conflict.
Why: lets the seed update what ships without ever overwriting a client's own choice. "Never
touched" stays distinguishable from "deliberately on."
Source: .dev/history/feature-catalogue/decisions.md
