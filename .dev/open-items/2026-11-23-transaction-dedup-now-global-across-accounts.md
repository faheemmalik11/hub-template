# 2026-11-23, QUESTION, transaction dedup is now global across accounts instead of per-account

A known, accepted residual risk from the Phase C2 redesign: if `provider_hash` ever collides
across two different accounts, the second would silently fail to insert. No evidence this happens;
not proven it can't.
Status: open
Source: .dev/history/pluggable-engine/phases.md
