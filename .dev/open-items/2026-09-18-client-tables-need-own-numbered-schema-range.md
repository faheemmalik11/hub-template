# 2026-09-18, ASK, client tables need their own numbered schema range

Every established client grows tables the shared schema doesn't have. Without a reserved range
(`supabase/schema/9000_<client>_*.sql`), the first client who needs one forks the schema.
Status: open
Source: .dev/history/multi-client-scaling/schema-at-scale.md
