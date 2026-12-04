# 2026-11-23, QUESTION, no compile-time guard against a column rename breaking an Edge Function

Every Edge Function calls `supabase-js` with raw strings, and the generated `Database` type
covers only 7 of 65 tables, so a column renamed in `supabase/schema/` but not in an Edge Function
compiles clean and only fails at request time in production — this already happened once (the
`provider_*` rename). Needs a decision: extend generated type coverage, or accept the risk and
rely on grep-before-rename discipline.
Status: open
Source: .dev/history/pluggable-engine/findings.md
