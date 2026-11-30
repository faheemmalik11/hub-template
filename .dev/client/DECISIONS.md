# Decisions

Append only. A choice that was made and why, so it does not get re-litigated or quietly
contradicted in a later session. Not for feature status, that is STATUS.md, and not for client
asks, that is OPEN-ITEMS.md.

Entry shape:

## YYYY-MM-DD, short decision title
Decision: what was chosen.
Why: the reason, including what was ruled out and why.
Supersedes: <earlier decision title>, only if this replaces one.

---

Entries below migrated 2026-11-30 from this worktree's own `planning/communication/sessions/`
log, archived in full at `.dev/client/history/sessions/`, which this file now replaces as the standing
decisions record.

## 2026-10-15, hide technical errors behind one chokepoint
Decision: raw/technical error messages never reach the UI directly. Every surface routes through
`errorText()` in `src/lib/data/format.ts` (already used by ~65 components).
Why: three real leaks were found this way: raw missing-credential messages, supabase-js's generic
non-2xx SDK message, and a raw permission key from `supabase/functions/_shared/permission.ts`.
Fixed via a new `edgeFunctionErrorText()` helper wired into 8 call sites in `bank.ts`/`team.ts`.
Source: .dev/client/history/sessions/2026-10/2026-10-15-supabase-link-and-error-handling.md

## 2026-10-15, reports and tax-reserve pages out of scope for van Oepen
Decision: `page.reports` and `page.tax_reserve` switched off via `feature_settings` on the live
project.
Why: neither is mentioned in the signed offer or either onboarding conversation.
Source: .dev/client/history/sessions/2026-10/2026-10-15-supabase-link-and-error-handling.md

## 2026-10-15, one planning folder, not two
Decision: the top-level `communication/` folder was merged into `planning/communication/`.
`.gitignore` updated from `communication/` to `planning/communication/`, verified ignored before
the move.
Source: .dev/client/history/sessions/2026-10/2026-10-15-supabase-link-and-error-handling.md

## 2026-11-12, accepted_means_it_was_paid stays off
Decision: `accepted_means_it_was_paid` stays off for van Oepen.
Why: confirmed already off; the flagged "paid" document was the real test voucher, not a
leftover of the old setting.
Source: .dev/client/history/sessions/2026-11/2026-11-12-lexware-live-testing-and-bank-switchoff.md

## 2026-11-12, bank and DATEV screens switched off
Decision: with the Lexware "paid" round-trip proven live, the bank/DATEV screens were switched
off and `bank.read`/`bank.write`/`payments.write` pulled from every role, per Fabian's explicit
ordering.
Why: Lexware now owns the paid status for this client, confirmed server-side that nobody,
including Super Admin, can still mark a document paid manually.
Source: .dev/client/history/sessions/2026-11/2026-11-12-lexware-live-testing-and-bank-switchoff.md

## 2026-11-16, never invent a Lexware payment term
Decision: when no payment due date is known yet, Lexware's `paymentConditions` field is omitted
entirely rather than defaulted to a generic term.
Why: Lexware derives a due date from `paymentConditions` and defaults to 14 days when none is
given, which made it dun invoices against the briefing's own "do not dun" rule.
Source: .dev/client/history/sessions/2026-11/2026-11-16-payment-due-date-testing-and-lexware-dunning-fix.md

## 2026-11-30, Living Immo has no precedent for the realised-price write-back
Decision: the original technical reason to wait on a Nik conversation before building the
realised-price PropStack write-back does not apply.
Why: `living-immo-hub`'s code was read directly; none of its 10 PropStack custom-field
write-back call sites write a price, and no price-related custom field constant exists in its
code at all. The write-back mechanism (`updateUnitCustomFields`) is already live and proven in
this Hub, and creating a new PropStack custom field needed no Nik either, for four other fields
this session.
Source: .dev/client/history/sessions/2026-11/2026-11-30-nik-not-needed-for-realised-price.md
