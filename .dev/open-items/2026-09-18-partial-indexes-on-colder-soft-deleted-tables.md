# 2026-09-18, ASK, partial indexes on colder soft-deleted tables

14 hot tables have partial indexes (`where deleted_at is null`); colder ones don't. Fine while
small, worth revisiting once a client's supplier list (etc.) gets long.
Status: open
Source: .dev/history/multi-client-scaling/schema-at-scale.md
