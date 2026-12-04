# 2026-10-15, QUESTION, BANKSapi/Pleo credentials and the bank-connections permission

Superseded, not actually open: the 2026-11-12 decision switched the bank/DATEV screens off
entirely and pulled `bank.read`/`bank.write`/`payments.write` from every role, per Fabian's
explicit ordering -- Lexware owns "paid" status for this client now. No bank or Pleo connection
is used, so there is nothing to configure. Wrongly carried forward as still-open in a later
session; corrected 30 Nov 2026 after being challenged on it.
Source: .dev/client/history/sessions/2026-10/2026-10-15-supabase-link-and-error-handling.md,
.dev/client/DECISIONS.md's "2026-11-12, bank and DATEV screens switched off" entry (D-005)
Status: done
