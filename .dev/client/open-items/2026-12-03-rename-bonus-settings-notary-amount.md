# 2026-12-03, ASK, rename bonus_settings.notary_amount

Fabian (section H.2): the column name still says notarisation while the bonus actually triggers
once both invoices are paid, not at notarisation. Nothing broken, but it will mislead the next
reader. Rename it in the template next time that area is touched -- a naming fix, not
client-specific, so it belongs on dev/main per this repo's own rule 4, not only on this branch.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: done
Note: already renamed to `handover_bonus_amount` on 27 Nov 2026 (migration
`20261127091000_rename_notary_amount.sql`), days before Fabian's message -- his claim was stale
when he wrote it, confirmed by grepping the codebase for `notary_amount` (no hits outside that
migration's own name) and `handover_bonus_amount` (used everywhere: schema, presets, components,
both locale files). Worth telling Fabian it was already done rather than redoing it.
