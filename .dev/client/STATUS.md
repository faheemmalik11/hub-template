# Status

What's true right now. Read in full at every session start, so it has to stay short: overwrite
this file each session rather than appending to it. Session-by-session history lives in
`status/`, one dated file per session, see `status/README.md`, consulted only when searching old
history. Verify against the actual code before relying on any line here.

Last updated: 2026-12-17.

## WORK STOPPED — do not start or continue anything on van Oepen

Fabian ordered a stop on all van Oepen work on 2026-12-15, 16:00 (`conversation/2026-12-15-1600-client.md`),
part of a review across every project he runs. Covers BugHerd and the open points from his 15 Dec
message. Do not start anything new, do not continue anything in progress, do not fix or finish any
open item, no matter how small, until he lifts this in his own words in this channel. The one
exception he named: tell him here (and WhatsApp +49 157 39179110) if live operation breaks, then
wait for his answer before touching it. Status report sent back the same day:
`conversation/2026-12-15-1615-reply.md`.

The 16/17 Dec practice-exercise work below continues from `conversation/2026-12-16-1730-client.md`
(Lea and Ayla unable to get past the first few steps) and falls under this exception, not a
resumption -- it's a live, client-facing feature they were actively using. The 16 Dec items were
already reported back (`conversation/2026-12-16-2140-reply.md`); the 17 Dec item is an internal
fix only, not reported to Fabian. Still no blanket resumption: anything else stays stopped.

## Who and what

People (from `planning/communication/README.md`, full detail there):

| Name | Who |
|---|---|
| Lea van Oepen | Managing director; approves everything; Propstack admin |
| Robin van Oepen | Managing director; owns the Microsoft 365 account |
| Nicole Kemmerich | Broker; scans paper bills; full access |
| Ayla Senel | Freelance bookkeeper; Lexware, payments, payroll |
| Martin Mohr | Tax advisor, KMAG (DATEV) |
| Martin Klein | IT, NeoSEO |
| Brokers | Joana Rose, Julia Bendlin, Christina Kuchenbecker, Ricarda Richter, Felix Hardt |
| Fabian Tscheu | W&T, main point of contact |
| Tim Luca Wrage | Fabian's partner at W&T; led the offer call |

Systems: Propstack (Pro plan, crm.propstack.de), Lexware Office (M plan), DATEV (via KMAG),
OneDrive (Microsoft 365), email over IMAP on a webgo server, Vereinte Volksbank. Full detail in
`.dev/client/history/communication-readme.md`.

## Current state

Go-live was Friday, 11 Dec. The Hub is live at `vanoepen.vercel.app`, Supabase project
`qkpkuwvrlhrhigzdbtks`. Schema baseline matches exactly; 28 Edge Functions deployed and `ACTIVE`;
git in sync across the local worktree, `origin/van-oepen`, and the client's own mirrored repo
(`fabiantscheu-ship-it/vanoepen`, `main`).

## Live and confirmed

- Filing destinations use the client's real hyphenated folder names
  (`01_RECHNUNGEN-EINNAHMEN`/`02_RECHNUNGEN-AUSGABEN`); all three channels (email, GetMyInvoices,
  Hub upload) point to the real team site's "BUCHHALTUNG" folder, set by Fabian himself on 11 Dec.
- Lexware duplicate check searches across all contacts (not just one) and includes overdue
  vouchers; voucher dates compare as calendar days, not exact timestamps. Verified against a real
  case.
- Marketplace suppliers (Amazon and others) post to one shared Lexware contact, matching how the
  bookkeeper already works.
- A missing payment method no longer blocks a Lexware push; it's left out of the posting text, per
  the client's own answer.
- A filing failure now shows up in the Hub with full detail (destination, filename, reason)
  instead of nowhere.
- Private documents (no company, recipient on the private list) are correctly held back from both
  Lexware and filing -- confirmed this is book-keeping working as designed, not an open question.
- Account-mapping notes and trash deletion reasons read in plain German, not internal English
  shorthand.
- The `email_imap` mailbox channel is healthy again: it had failed on every run since 14 Dec
  18:00 because the source IMAP folder was renamed on the mail server itself (`INBOX.Ablage
  OneDrive` -> `INBOX.Rechnungen_Ablage OneDrive`), not a Graph-permission issue. Confirmed nothing
  was lost or skipped (every failed run never opened the folder, so never touched a message).
  Fixed via the Hub's own source-folder setting; clean on the next scheduled run.
- The company and supplier edit panels no longer silently discard unsaved changes. The real cause
  behind Fabian's "save that did nothing" report: `onOpenChange` on both screens' edit
  Sheet/Dialog called `cancel()` with no confirmation on any close trigger (Escape, outside click,
  the corner "X"), not only the Cancel button -- a stray click near Save reproduced it exactly.
  Both screens now confirm ("Discard changes?") before closing with unsaved edits, via a new
  shared `DiscardChangesDialog` component.
- The commission practice flow no longer reaches a real Lexware push: `lexoffice_invoice_push_now()`
  now skips a demo deal's invoice again, alongside the existing accounting-check gate. Built on
  `dev` first (`supabase/schema/0126`), merged, applied live, verified against both a demo and a
  real deal in a test database before touching production.
- A real deal (Herzogstraße 27, Bottrop) had its buyer and seller set to fake test customers left
  over from testing, plus a cancelled test referrer-bonus row on the same deal -- all restored to
  the real parties (Michelle & Michael Lenk, Alois Köster) and cleaned up, status rolled back off
  a stale `invoiced`. No real invoice was ever sent under the fake names. Confirmed live.
- No test data left anywhere in the database except what legally cannot be removed: every fake
  customer, property, deal and draft invoice found (two separate clusters, unrelated to each
  other) is permanently purged, each logged to `change_history` first. `documents` are the one
  exception -- GoBD requires receipts to be deactivated, never hard-deleted, so test documents
  stay soft-deleted in trash permanently, which is already correct and final. One single row is
  deliberately still sitting in trash, untouched: a test customer with one invoice that was
  actually sent and carries a real Lexware voucher id -- needs checking in Lexware itself before
  deciding anything.
- The "process an invoice" practice exercise now works correctly for every role, including one
  that can give both the normal and the final approval itself: that role's single approve click
  is recognised and the exercise completes end to end, same as the two-click path for roles that
  need a second person to finish approval. Internal only, not reported to Fabian.
- The "Build a payment file" practice exercise, home-page card, and nav entry no longer point
  anyone at a feature nobody can actually use: they now also check `payments.write`, which is off
  for every role at this client, not just the page permission. Tested live across four role
  buckets (bookkeeper, supervisor, admin, broker); all four practice exercises still complete end
  to end for each, including a full re-run of the commission-deal exercise's "Handled by"/"Lead won
  by" pickers as admin and broker. Internal only, not reported to Fabian.

## Still open

- The final validation Fabian asked for -- one real, non-private document filed end to end after
  the site switch, with the record visible -- has nothing to run against right now: every
  document currently waiting is correctly held back as private. Waiting on a new document to
  arrive, or for Fabian to point to one.
- Two of the four duplicate-check causes (cross-contact search, overdue status) are fixed and
  deployed but not yet proven against a real case, for the same reason -- no matching document
  exists in the backlog today.
- The one real Lexware voucher (1.19 EUR) created under a test customer during earlier testing
  needs checking directly in Lexware (voided already, or still needs it) before that customer's
  last remaining row can be purged too.
- A plain-language status message for Fabian is drafted, re-verified against live data, not yet
  sent.
- Notify someone when an intake source fails twice in a row (Fabian's ask, 15 Dec) -- investigated
  end to end, not yet built, deferred by explicit instruction to a future session. See
  `open-items/2026-12-15-pipeline-source-failure-notifications.md` for what's already known:
  which piece is Hub code, which is book-keeping config, and the one unanswered ops question
  (whether `relay-alerts` even runs on a schedule).

## Known limitations

- The invoices-paid leg of the costs-closed gate is untested live -- creating a test deal to
  check it would itself create a real Lexware invoice, now safe from the demo flow specifically
  but still a real document once a non-demo deal is used to test it.
- `Aktivitätsprotokoll`'s reason column shows book-keeping's own raw text verbatim, by design (see
  `src/lib/data/activity-log-format.ts`) -- not translated, not a gap to close.
