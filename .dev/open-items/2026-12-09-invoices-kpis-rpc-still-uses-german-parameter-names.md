# 2026-12-09, ASK, invoices_kpis RPC still uses German parameter names

Source: found while fixing the private_hold exclusion mismatch on van Oepen's own branch
(see that branch's own `.dev/client/` for the client-specific fix).
Status: new

`public.invoices_kpis()` (`supabase/schema/0011_functions.sql`) takes German parameter names:
`p_gesellschaft`, `p_objekt`, `p_belegart`, `p_zahlung`, `p_von`, `p_bis`, `p_ampel`, `p_archiv`,
`p_faellig_von`, `p_faellig_bis`, `p_faellig_unbekannt`. Pre-existing, not introduced recently.
Violates this repo's "English everywhere, including stored values" / "English only, everywhere a
developer types" rule.

Renaming requires updating every caller that builds the RPC's named-argument object, not just the
function: `src/data/documents/documents.ts`, `src/data/manual-bookings/manual-bookings.ts`,
`src/data/tax/tax.ts`, `src/lib/data/use-bwa-scope.ts`, `src/lib/api/invoice-intent.functions.ts`,
plus the function's older historical schema-snapshot copies (`0050`, `0084`, `0086`, `0089`).
Deliberately not done inline while fixing an unrelated bug in this same function, to avoid
re-testing five unrelated screens (documents, manual bookings, tax/BWA, invoice-intent AI search)
under one change. Worth its own pass: rename the parameters, update every call site, re-test each
affected screen.
