# Decisions

Append only. A choice that was made and why, so it does not get re-litigated or quietly
contradicted in a later session. Not for feature status, that is STATUS.md, and not for client
asks, that is OPEN-ITEMS.md.

Every entry gets an ID, `D-001` upward, assigned once and never reused, even once a decision is
superseded. The ID exists so an index table can reference an entry without renumbering anything
later.

Entry shape:

## D-NNN, YYYY-MM-DD, short decision title
Decision: what was chosen.
Why: the reason, including what was ruled out and why.
Supersedes: <earlier decision ID>, only if this replaces one.

Once this file passes about 15 entries, add an index table right after this header, before the
first entry: columns ID, Title, Status (`active` or `superseded`), Date, Area. Keep it in sync
when adding a new entry past that point, it is what makes a long log skimmable instead of
something nobody reads past the first few.

---

Entries below migrated 2026-11-30 from this worktree's own `planning/communication/sessions/`
log, archived in full at `.dev/client/history/sessions/`, which this file now replaces as the standing
decisions record.

## D-001, 2026-10-15, hide technical errors behind one chokepoint
Decision: raw/technical error messages never reach the UI directly. Every surface routes through
`errorText()` in `src/lib/data/format.ts` (already used by ~65 components).
Why: three real leaks were found this way: raw missing-credential messages, supabase-js's generic
non-2xx SDK message, and a raw permission key from `supabase/functions/_shared/permission.ts`.
Fixed via a new `edgeFunctionErrorText()` helper wired into 8 call sites in `bank.ts`/`team.ts`.
Source: .dev/client/history/sessions/2026-10/2026-10-15-supabase-link-and-error-handling.md

## D-002, 2026-10-15, reports and tax-reserve pages out of scope for van Oepen
Decision: `page.reports` and `page.tax_reserve` switched off via `feature_settings` on the live
project.
Why: neither is mentioned in the signed offer or either onboarding conversation.
Source: .dev/client/history/sessions/2026-10/2026-10-15-supabase-link-and-error-handling.md

## D-003, 2026-10-15, one planning folder, not two
Decision: the top-level `communication/` folder was merged into `planning/communication/`.
`.gitignore` updated from `communication/` to `planning/communication/`, verified ignored before
the move.
Source: .dev/client/history/sessions/2026-10/2026-10-15-supabase-link-and-error-handling.md

## D-004, 2026-11-12, accepted_means_it_was_paid stays off
Decision: `accepted_means_it_was_paid` stays off for van Oepen.
Why: confirmed already off; the flagged "paid" document was the real test voucher, not a
leftover of the old setting.
Source: .dev/client/history/sessions/2026-11/2026-11-12-lexware-live-testing-and-bank-switchoff.md

## D-005, 2026-11-12, bank and DATEV screens switched off
Decision: with the Lexware "paid" round-trip proven live, the bank/DATEV screens were switched
off and `bank.read`/`bank.write`/`payments.write` pulled from every role, per Fabian's explicit
ordering.
Why: Lexware now owns the paid status for this client, confirmed server-side that nobody,
including Super Admin, can still mark a document paid manually.
Source: .dev/client/history/sessions/2026-11/2026-11-12-lexware-live-testing-and-bank-switchoff.md

## D-006, 2026-11-16, never invent a Lexware payment term
Decision: when no payment due date is known yet, Lexware's `paymentConditions` field is omitted
entirely rather than defaulted to a generic term.
Why: Lexware derives a due date from `paymentConditions` and defaults to 14 days when none is
given, which made it dun invoices against the briefing's own "do not dun" rule.
Source: .dev/client/history/sessions/2026-11/2026-11-16-payment-due-date-testing-and-lexware-dunning-fix.md

## D-007, 2026-11-30, Living Immo has no precedent for the realised-price write-back
Decision: the original reason to check Living Immo's own approach before building the
realised-price PropStack write-back no longer applies.
Why: `living-immo-hub`'s code was read directly; none of its 10 PropStack custom-field
write-back call sites write a price, and no price-related custom field constant exists in its
code at all. The write-back mechanism (`updateUnitCustomFields`) is already live and proven in
this Hub, and creating a new PropStack custom field needed no outside input either, for four
other fields this session.
Source: .dev/client/history/sessions/2026-11/2026-11-30-no-precedent-for-realised-price-writeback.md

## D-008, 2026-11-30, PropStack's native Realisierter Preis field cannot be written via the API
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

## D-009, 2026-11-30, PropStack Dropdown/Nutzer-Dropdown custom fields return a number, not a string
Decision: `customField()` in `src/lib/crm/propstack.ts` coerces a numeric custom-field value to a
string before passing it to `text()`; a new `customFieldNumber()` reads it directly where a
number is what's actually wanted. `commissionShareModel()` now maps from the numeric value (10 /
50) instead of a string label that never actually arrives.
Why: confirmed live, not assumed -- wrote real test values to the four already-defined
"Provisionsbeteiligung" custom fields on a real property (Richard-Wagner-Straße 4) via a
temporary test Edge Function (deployed, used, then deleted), since none of these fields are
placed anywhere in PropStack's own property-page layout and can't be entered through its UI at
all. Before the fix, all four synced columns stayed silently null: `text()` throws when called on
a number (`value?.trim()` is not a function on a number), which aborted that one unit's row
inside `toSyncedProperty()`'s object-literal evaluation; the failure was invisible because the
error only interrupts that unit's fields quietly rather than surfacing anywhere. Also found the
dropdown's raw value is the leading number parsed out of the option's own label text
("10 % ohne Kostenabzug" -> 10), not the label string the old lookup table was matching against,
which would have mismatched even once the crash was fixed. Verified fixed against the same real
property: all four columns now populate correctly, confirmed by direct re-sync and a regression
test (`propstack.test.ts`) reproducing the exact numeric shape. Test values removed afterward and
confirmed cleared by a second sync; the real `referrer_contact_external_id` value on that same
property was left untouched throughout.
Source: .dev/client/history/sessions/2026-11/2026-11-30-no-precedent-for-realised-price-writeback.md

## D-010, 2026-11-30, Lexware payment/cancellation webhook already registered and live
Decision: the Lexware payment/cancellation webhook is already registered and live on van Oepen's
real account; nothing needed building for van Oepen itself.
Why: Lexware's own developer docs site (developers.lexware.io) gave two contradictory shapes for
the event-subscriptions POST body across two separate reads (singular `eventType` string vs
plural `eventTypes` array, with different example event names) -- it is JS-rendered and almost
certainly being summarised by a model that fabricates plausible JSON rather than reading real
content, so neither was trusted. Checked the live account directly instead, via a temporary
read-only Edge Function (deployed, invoked once, deleted): `GET /v1/event-subscriptions` on the
real Lexware account returned all three needed subscriptions (`payment.changed`,
`voucher.changed`, `voucher.deleted`) already active, created 25 Nov 2026, pointing at the correct
`lexoffice-webhook` function URL, with `organizationId` matching the account. This settles the
real shape too: the response wraps its array in `content`, not bare, and `eventType` is a single
string (the first doc read happened to be right; the second was the fabricated one). Nobody had
updated OPEN-ITEMS.md to reflect that this had already been done outside the Hub's own code.
A generic, idempotent `lexoffice-webhook-register` Edge Function was still built and deployed (on
`dev`, merged into this branch) using the now-verified shape, for the next client this template is
cloned/branched for -- not invoked against van Oepen beyond the read-only diagnostic, since
nothing here needs registering again.
Source: live Lexware API, verified 30 Nov 2026.
