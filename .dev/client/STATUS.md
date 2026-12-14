# Status

What's true right now. Read in full at every session start, so it has to stay short: overwrite
this file each session rather than appending to it. Session-by-session history lives in
`status/`, one dated file per session, see `status/README.md`, consulted only when searching old
history. Verify against the actual code before relying on any line here.

Last updated: 2026-12-14.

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
- The commission practice flow no longer reaches a real Lexware push: `lexoffice_invoice_push_now()`
  now skips a demo deal's invoice again, alongside the existing accounting-check gate. Built on
  `dev` first (`supabase/schema/0126`), merged, applied live, verified against both a demo and a
  real deal in a test database before touching production.
- A real deal (Herzogstraße 27, Bottrop) had its buyer and seller set to fake test customers left
  over from testing -- restored to the real parties (Michelle & Michael Lenk, Alois Köster) and
  its status rolled back off a stale `invoiced`. No real invoice was ever sent under the fake
  names. Confirmed live.
- No test data left live in the database: the two fake customers above, two orphaned fake
  properties, and a handful of fake customers/documents already sitting in trash are all
  soft-deleted, not visible anywhere in the app.

## Still open

- The final validation Fabian asked for -- one real, non-private document filed end to end after
  the site switch, with the record visible -- has nothing to run against right now: every
  document currently waiting is correctly held back as private. Waiting on a new document to
  arrive, or for Fabian to point to one.
- Two of the four duplicate-check causes (cross-contact search, overdue status) are fixed and
  deployed but not yet proven against a real case, for the same reason -- no matching document
  exists in the backlog today.
- Whether to permanently purge a handful of leftover test records sitting in trash (5 fake
  customers, a few test documents) is undecided -- their reasons are already in German, nothing
  destructive done yet.
- A plain-language status message for Fabian is drafted, re-verified against live data, not yet
  sent.

## Known limitations

- The invoices-paid leg of the costs-closed gate is untested live -- creating a test deal to
  check it would itself create a real Lexware invoice, now safe from the demo flow specifically
  but still a real document once a non-demo deal is used to test it.
- `Aktivitätsprotokoll`'s reason column shows book-keeping's own raw text verbatim, by design (see
  `src/lib/data/activity-log-format.ts`) -- not translated, not a gap to close.
