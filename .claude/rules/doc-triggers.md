---
paths:
  - "supabase/functions/bank-*/**"
  - "supabase/functions/lexoffice-*/**"
---

A change to a code area with a settled plan and a change to that plan happen in the same pass,
never one now and the other "later", this is the rule above made concrete so it can't be missed:

- Touching `supabase/functions/bank-*` or anything under the bank sync/reconciliation path →
  update `.dev/plans/features/banksapi-implementation-spec.md`.
- Touching `supabase/functions/lexoffice-*` → update `.dev/plans/features/lexoffice-sync.md`.

As this template (or a client branch) grows more distinct subsystems, add their trigger here too.
A change without a matching plan update is incomplete, the same discipline as the rule above,
just made concrete per area instead of left general.
