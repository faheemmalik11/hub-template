# D-008, 2026-11-30, PropStack's native Realisierter Preis field cannot be written via the API

Decision: the write-back must use the new custom field "Realisierter Verkaufspreis"
(`realisierter_verkaufspreis`), not PropStack's native field, even though they look like the
same price to a human.
Why: the native field is `sold_price`, confirmed by `src/lib/crm/propstack.test.ts:19` labelling
`sold_price` as "Realisierter Preis" in the UI. An earlier session already found and documented
in code (`supabase/functions/propstack-deal-values-push/index.ts:85-87`) that PropStack's API
rejects or silently drops writes to `sold_price`, confirmed against the real account, not
assumed. I reconfirmed the field itself works when a human edits it live in the PropStack UI
(wrote 375000 on Memelstraße 19, id 4360571, persisted after reload), which is consistent: the
UI path works, the API path does not. The Hub already reads `sold_price` hourly into
`properties.sold_price`, so PropStack to Hub needs no new code either way.
Source: .dev/client/history/sessions/2026-11/2026-11-30-no-precedent-for-realised-price-writeback.md
