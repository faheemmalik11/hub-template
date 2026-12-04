# 2026-11-23, QUESTION, resolve bank-sync's locale parser from tenant config, not a hardcoded default

`normalize.ts`/`format.ts` call `createLocaleParser` but always with the hardcoded
`DEFAULT_LOCALE_SETTINGS` constant, never with `tenantLocaleSettings()`. Wiring is open (Phase G).
Status: open
Source: .dev/history/pluggable-engine/phases.md
