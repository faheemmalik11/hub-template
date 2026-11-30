# Status

Last updated: 2026-11-30, migrated from this worktree's own `planning/communication/sessions/`
log, content reflects session state through 2026-11-30. Verify against the actual code before
relying on any line here.

## Who and what

People (from `planning/communication/README.md`, full detail there):

| Name | Who |
|---|---|
| Lea van Oepen | Managing director; approves everything; Propstack admin |
| Robin van Oepen | Managing director; owns the Microsoft 365 account |
| Nicole Kemmerich | Assistant; scans paper bills; full access |
| Ayla Senel | Freelance bookkeeper; Lexware, payments, payroll |
| Martin Mohr | Tax advisor, KMAG (DATEV) |
| Martin Klein | IT, NeoSEO |
| Brokers | Joana Rose, Julia Bendlin, Christina Kuchenbecker, Ricarda Richter, Felix Hardt |
| Tim Luca Wrage | Fabian's partner at W&T; led the offer call |

Systems: Propstack (Pro plan, crm.propstack.de), Lexware Office (M plan), DATEV (via KMAG),
OneDrive (Microsoft 365), email over IMAP on a webgo server, Vereinte Volksbank. Full detail in
`.dev/client/history/communication-readme.md`.

## Implemented

- Supabase project `qkpkuwvrlhrhigzdbtks` ("vanoepen") linked; schema baseline confirmed to match
  exactly (79/79 tables, 161/161 functions, 11/11 views); all 13 Edge Functions deployed and
  `ACTIVE`.
- Technical/internal errors hidden behind one chokepoint, `errorText()`/`edgeFunctionErrorText()`
  in `src/lib/data/format.ts`, used by ~65 components.
- `page.reports` and `page.tax_reserve` switched off, out of scope for this client.
- Lexware incoming-document push tested end to end against a real account; three real bugs found
  and fixed (`featureIsLive()` comparing a row object to a string, a stale `taxRatePercentage`
  field name, voucher amount sent gross instead of net under `taxType: "net"`).
- Payment-status read-back (`lexoffice-payment-sync`) tested against a real voucher,
  `paid_at`/`paid_source: "lexware"` set correctly; CORS headers fixed; scheduled every 15
  minutes in `supabase/catalogue.sql`.
- Bank/DATEV screens switched off, `bank.read`/`bank.write`/`payments.write` pulled from every
  role; confirmed server-side nobody, including Super Admin, can mark a document paid manually.
- `paymentsHandledExternally`, a generic template-wide fix, hides the bank transfer card,
  reconciliation section and DATEV ladder step when those flags are off.
- A nightly `pg_cron` job, `purge_stale_demo_data()`, hard-deletes `is_demo` rows after 48 hours;
  real client trashed data is left untouched.
- Payment due-date fields (§4.2/§4.3) tested live; two real Lexware due-date bugs fixed (Lexware
  ignores a direct due-date field and derives one from `paymentConditions`, which was omitted
  entirely when no due date is known, instead of defaulting to a 14-day term).
- Commission-invoice generation from an approved deal, and the referrer credit-note-on-paid step,
  verified live on `vanoepen.vercel.app`.
- Costs-closed gate (task #25) tested live through onboarding practice mode: the company-lead
  share bonus waits on both costs closed and invoices paid; the handover bonus waits only on
  invoices paid.
- Historical referrer import (item C) fully confirmed against the real spreadsheet: all 13
  referrer rows already imported as legacy payouts; of the Hub's pre-existing deals, exactly one
  matches a spreadsheet address and is already linked correctly, the other nine have no
  corresponding row since the spreadsheet predates their notary dates.
- A commission-reporting permission leak fixed: the Reporting tab and its nested per-deal
  breakdown now respect the same commission-hide check as the deal list/detail pages (previously
  showed commission totals to Ayla with no permission check at all).
- Mail-template salutation fixed (`customers.salutation`, full-name fallback, never derived from
  the name); the NULL-due-date invoice root-caused (the property's own due date was never
  entered, not a code bug); empty payment-term labels wired per-side into the real Lexware push.
- Duplicate-cron-job fix corrected: the catalogue-driven row is the one source of truth, the
  legacy direct `cron.schedule` in `0046_purge_demo_data.sql` removed.
  `bonus_settings.notary_amount` renamed `handover_bonus_amount` everywhere.
- Confirmed live and accurate, not assumed: A.1, A.2, A.5, A.8, A.10, A.12, both of B's releases,
  D (154 real Lexware webhook events received), H.2, and F (mail templates carry the real German
  text).
- `living-immo-hub`'s code reviewed directly: no PropStack price write-back precedent exists
  there, and the write-back mechanism (`updateUnitCustomFields`) is already live and proven in
  this Hub via the payment-due-date feature.

## In progress

- Referrer/Tippgeber settings rebuild: payout timing needs to move from two hardcoded values to
  a stage-based choice (van Oepen's answer: invoice issued); the 4th referrer tier (€2,000+)
  needs to be editable in the UI, not hidden; `bonuses.suggest_referrer` still live pending a
  decision to switch it off.
- Approval threshold confirmed at €1,000 gross with the client, second-stage approver
  configurable, whole rule switchable off, implementation status against the live code not
  re-confirmed since.
- Six-week admin reminder job is built but still off and unfired.
- §4.4 (PropStack payment-due-date write-back) not started.
- Realised-price PropStack write-back: technically unblocked (see DECISIONS.md), not yet built,
  waiting on Fabian's call on whether to build it now.

## Known issues

- `outgoing_invoices_lexoffice_push` has no demo guard. Walking the commission practice flow to
  its last step sends a real, undeletable Lexware invoice, already happened once (a real
  €21,241.50 invoice for "TEST Buyer").
- The invoices-paid leg of the costs-closed gate is untested live: no live deal has all
  commission invoices paid yet, and creating one risks the same real-invoice problem above.
- `referrer_contact` field identity is unconfirmed, see OPEN-ITEMS.md.
- Nicole Kemmerich holds admin rights nobody recalls granting, not investigated.
- Whether this client's book-keeping tenant runs the `date_type_issuer` filename module is
  unconfirmed; this Hub's own `filename_settings.convention` is still the default.
- Four real test Lexware invoices/Hub rows need cleanup, paused pending confirmation of which the
  user already touched (Lexware only allows voiding, not deleting, a finalised invoice).
- `planning/mayestate2/` was found tracked on the shared `dev` branch itself, a different
  client's name in the shared codebase, against that `CLAUDE.md`'s own hard rule. Flagged here
  since it was found from this branch, not acted on, belongs to the separate shared-`dev`
  migration pass.
