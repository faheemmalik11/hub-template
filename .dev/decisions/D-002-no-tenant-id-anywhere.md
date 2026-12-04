# D-002, 2026-09-17, no tenant_id anywhere

Decision: each client gets their own Supabase project/database; no `tenant_id` column, no shared
multi-tenant schema.
Why: the database already is the client. A tenant column would guard a boundary that already
exists structurally.
Source: .dev/history/feature-catalogue/decisions.md
