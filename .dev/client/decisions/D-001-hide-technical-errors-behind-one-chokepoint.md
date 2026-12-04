# D-001, 2026-10-15, hide technical errors behind one chokepoint

Decision: raw/technical error messages never reach the UI directly. Every surface routes through
`errorText()` in `src/lib/data/format.ts` (already used by ~65 components).
Why: three real leaks were found this way: raw missing-credential messages, supabase-js's generic
non-2xx SDK message, and a raw permission key from `supabase/functions/_shared/permission.ts`.
Fixed via a new `edgeFunctionErrorText()` helper wired into 8 call sites in `bank.ts`/`team.ts`.
Source: .dev/client/history/sessions/2026-10/2026-10-15-supabase-link-and-error-handling.md
