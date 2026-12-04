# 2026-11-23, ASK, workflow-status i18n keys never followed the English rename

Both locale files still use the pre-rename German key names (`eingegangen`, `in_pruefung`, etc.)
instead of the English `workflow_status` enum values the code now expects, so every workflow
status badge renders the raw key instead of a translated label. About 30-40 key renames across
both files, scoped but deliberately not yet done.
Status: open
Source: .dev/history/pluggable-engine/findings.md
