# Status

What's true right now. Read in full at every session start, so it has to stay short: overwrite
this file each session rather than appending to it. Session-by-session history lives in
`status/`, one dated file per session, see `status/README.md`, consulted only when searching old
history. Verify against the actual code before relying on any line here.

Last updated: 2026-12-11. Originally migrated from this worktree's own
`planning/communication/sessions/` log on 2026-11-30.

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
- Re-confirmed live, 30 Nov 2026: all three invoice mail templates exist with the exact subjects
  from the spec (Buyer; Seller under €500k; Seller at/above €500k with the donation line),
  `donation_settings.threshold_amount = 500000.00`. This was briefly mis-stated later the same
  day as still blocked on an attachment -- it is not, it was already done (task #62).
- Six-week admin reminder job (`payment_due_date_reminder`) confirmed live and firing, 42 days,
  correcting an earlier stale note here that said it was off.
- Realised-price PropStack write-back built and verified live: `propstack-deal-values-push` now
  also pushes `deals.purchase_price` into the custom field "Realisierter Verkaufspreis"
  (`realisierter_verkaufspreis`, group "Verkaufspreis") whenever a deal's financial side is saved.
  Deployed to the live project and confirmed via PropStack's own audit log on a real deal (CRM-5609605,
  Richard-Wagner-Straße 4): "Realisierter verkaufspreis: k.A. → 350.000 €". The native "Realisierter
  Preis" field stayed blank, confirming the API still can't write it (see DECISIONS.md, D-008). Not
  committed yet.
- `referrer_contact` (the 5th PropStack field Fabian's follow-up flagged as missing) now syncs and
  resolves end to end, verified live on a real deal: `properties.referrer_contact_external_id`
  reads from PropStack's existing "Verknüpfte Kontakte" relationships (a `partner` relationship
  named "Tippgeber"), not a custom field. A new read-only Edge Function
  (`propstack-contact-lookup`) fetches the real contact's name/email so a human can match or
  create the Hub customer -- manual-match, never automatic, per
  `.dev/client/plans/features/propstack-seven-fields.md` section 2. New `ReferrerContactSuggestion` card on
  the deal's Ownership & Status tab offers "use existing" or "create customer" depending on
  whether `customers.crm_external_id` already matches. Tested against the real case on
  Richard-Wagner-Straße 4 (CRM-5609605, already documented in its own Warnhinweis note as
  referred by Christian Weyhofen): created the matching customer from the real PropStack contact,
  linked it as the deal's referrer, saved, and the existing referrer-bonus card picked it up
  immediately with no further code -- `deals.referrer_customer_id` confirmed set in the database.
  Deployed (Edge Function) and dev-server tested (frontend, not yet deployed to Vercel -- nothing
  pushed). Not committed yet.
- Found and fixed a real bug in the other four PropStack fields' sync (referrer_tier,
  commission_share_user, commission_share_model, handover_bonus_user), present since they were
  first built: PropStack returns a Dropdown/Nutzer-Dropdown custom field's value as a raw number,
  not a string, and the old `customField()`/`text()` path threw on a number, silently failing
  that one unit's row with no visible error. Also found the dropdown's value is the leading
  number parsed from the option's own label (10/50), not the label string the old lookup table
  matched against. Fixed both, verified against real test values written directly via PropStack's
  API (these fields aren't placed in PropStack's own property-page layout, so there was no UI
  path to enter them) on Richard-Wagner-Straße 4, removed afterward, confirmed cleared by a
  second sync. Regression test added. Deployed (Edge Function). See DECISIONS.md (D-009).
- Referrer payout timing is a stage-based choice (notarised/invoiced/commission_received), live
  value `invoiced`, matching van Oepen's 11 Nov answer; the 4th referrer tier (€2,000+) is already
  an editable field in the bonus settings dialog, not hidden. Both were already built; only
  `bonuses.suggest_referrer` was switched off, see Implemented below.
- Approval threshold re-confirmed live, 30 Nov 2026: one `approval_rules` row, `min_amount =
  1000.00`, `skip_step_2 = false`, step 1 Ayla Senel, step 2 Robin Van Oepen -- matches "either
  one of them, not both... €1,000 gross, above which the document additionally goes to
  management" exactly.
- Outgoing-invoice two-stage accounting check confirmed live: `invoice_settings.
  require_accounting_check` (default off, switchable) holds the auto-push to Lexware until a
  human sets `accounting_checked_at`; live value is `true`. Matches "a check by accounting
  between creation and Lexware... switched off later" exactly.
- Ayla's hidden commission fields confirmed live: the single `deals.commission_read` gate hides
  exactly the per-deal commission column/figures (deal list, deal detail's draft-invoice amounts
  and commission overview card, agent reporting tabs) -- nothing broader. `bookkeeper` role does
  not have the permission, no personal override on Ayla's own user row either.
- Re-checked, 30 Nov 2026: the Lexware payment/cancellation webhook was already registered on van
  Oepen's real account (all three subscriptions active since 25 Nov, confirmed via
  `GET /v1/event-subscriptions`), registered outside this codebase -- it was wrongly logged
  earlier the same day as still needing code written. Delivery mechanics are proven live: 157 real
  events received since registration, `lexware_webhook_events` shows zero `failed:` outcomes, so
  signature verification, dedup and the organization check all work. What is NOT yet proven: every
  one of those 157 came back "no matching record" -- none were for a voucher the Hub itself ever
  pushed (only one document and one outgoing invoice have ever carried an `accounting_external_id`
  at all, and that document's one paid status predates the webhook's registration by two weeks, so
  it came from the 15-minute poll, not the webhook). The webhook has never yet had the chance to
  apply a real status change end to end; it will the next time a Hub-pushed voucher's status
  changes in Lexware after 25 Nov. A generic, idempotent `lexoffice-webhook-register` Edge
  Function was built and deployed anyway, for the next client this template is cloned/branched
  for. See DECISIONS.md (D-010).
- `bonuses.suggest_referrer` switched off, 30 Nov 2026. It was not a deliberate decision: the
  `feature_settings` audit columns show it was switched on 20 Nov 10:34:27 UTC alongside
  `bonuses.suggest` for that day's live bonus test, and only `bonuses.suggest` was reverted at
  14:57:38 the same day -- this one was simply never turned back off. Its own catalogue
  description says to switch it on only once the client has confirmed the values, which still
  has not happened. Confirmed off live. The rest of the referrer-settings rebuild this line used
  to describe is partially done: payout timing is a stage-based dropdown, live value `invoiced`,
  matching van Oepen's answer; the 4th referrer tier is already an editable field in the settings
  dialog alongside tiers 1-3. `referrer_bonus_tier()` was found 1 Dec 2026 still running its
  original, pre-rebuild body (checked the live function definition directly, not the schema
  files), and both undeployed rewrites (`0036`, `0043`) turned out to have their own bug, a
  missing `not is_legacy_payout` filter 0032's live version has. Fixed and deployed the same day:
  `supabase/schema/0104_referrer_bonus_tier_restores_filters.sql` on `dev`, merged into
  `van-oepen`, applied live. The live function now reads all four `bonus_settings` columns via
  `deal_stage_reached()` and keeps both the `is_legacy_payout` and `status <> 'cancelled'`
  filters; confirmed via `pg_get_functiondef` before and after, and a rollback-safe transaction
  test proving a legacy-payout row and a cancelled row both still fail to advance a referrer's
  tier. `bonuses.suggest_referrer` left off; this only unblocks turning it on later, doesn't do
  it. Full test record in
  `.dev/client/plans/features/referrer-bonus-tier-stage-settings.md`. See
  `.dev/client/open-items/2026-11-11-rebuild-referrer-settings-as-stage-based-choice.md`.
- Confirmed, 30 Nov 2026: "four required fields, not seven" is already correctly built.
  `UNMAINTAINED_CRM_FIELDS` in `src/components/commission/unmaintained-crm-fields.ts` is exactly
  `purchase_price`, `notarised_on`, `buyer_rate`, `seller_rate` -- no living area, no room count.
- §4.4's Hub-native half built and verified live, 1 Dec 2026: `deals.purchase_price_due_date`,
  entered by hand next to Purchase price on the deal details tab. A real bug was found testing
  it end to end on a real deal -- `save_deal()` silently dropped the value on every save, since
  that RPC lists its writable columns explicitly and was never updated for the new one. Fixed on
  `dev` (migration `0103`), merged and applied live. See
  `.dev/client/plans/features/purchase-price-due-date-propstack.md` for the full test record.

## Implemented, 4-7 Dec (go-live push against Fabian's 3 Dec section K, previously not folded in here)

- Referral-date field built and deployed: `referral_first_contact_on` synced from PropStack
  (`supabase/schema/0107`/`0108`), `referrer_bonus_tier()`'s year anchor switched from the deal's
  `notarised_on` to this field, effective from 1 Jan 2027 per the client's own transition rule
  (historical referrals keep the notary-date anchor).
- Referrer-turnover question built and live: a required per-bonus answer
  (`deal_referrer_bonuses.has_other_business_turnover`), blocking, enforced server-side in
  `mark_referrer_bonus_paid`. The compliant "yes" credit-note path is built but switched off --
  three judgment calls (numbering range, net/gross on the bonus amount, VAT rate default) still
  need Fabian's or the adviser's sign-off, see
  `.dev/client/open-items/2026-12-04-confirm-three-judgment-calls-on-the-compliant-referrer-credit-note.md`.
- `bonus_settings.notary_amount` renamed `handover_bonus_amount` (done 27 Nov, predates Fabian
  even asking for it 3 Dec).
- Lexware push refuses a missing VAT rate instead of defaulting it (D-011); the due-date gate was
  briefly hard-blocked then correctly reverted the same day once the client's own 3 Dec decision
  was read (D-012 superseded by D-013: an invoice with no due date goes out, not blocked).
- `bonus_settings.referrer_reduces_broker_basis` switched on live. Worked example delivered 7 Dec,
  per Fabian's own instruction that day ("build it with sample numbers, today, don't wait for a
  real deal"): built live on the real Hub's own sanctioned practice/demo mode (isolates demo rows
  from real bookkeeping), a referrer on tier 2 (€1,500) and an agent on the 50% model. Written up
  in Fabian's own wording from his 7 Dec ask ("Gross commission, Referrer fee deducted, Costs and
  the 1,500 personnel flat rate deducted, Agent's share") using the €9,000.00 net-of-VAT figure
  the deduction chain actually runs on (the Hub's own card calls this line "Net commission";
  gross incl. 19% VAT is €10,710.00, which does not reconcile): Gross commission €9,000.00,
  Referrer fee deducted -€1,500.00, Costs and the 1,500 personnel flat rate deducted -€1,500.00,
  Agent's share (Joana Rose) €3,000.00 -- matches (9000-1500-1500)*50%=3000 exactly. All test state
  (practice deal, referrer bonus row, `bonuses.suggest` flag, practice mode) reverted immediately
  after. Not yet sent to Fabian -- going out as part of the end-of-day report. See
  `.dev/client/open-items/2026-12-01-build-referrer-reduces-broker-basis-end-to-end.md`.
- `feature_settings` `page.open_items` switched on, confirmed resolving through `live_features()`.
  Tested end to end live: both tabs render real data correctly (`v_open_items` reads
  `documents.paid_at` from Lexware's own sync, correct independent of bank sync). The screen's own
  copy was wrong for this tenant (described itself as bank-reconciliation, had a dead "Missing"
  tab/match action) -- fixed generically on `dev` (`55f8d2e`): when `lexoffice.document_sync` is
  on, the screen shows "Open items" copy and hides the bank-specific tab/action, the same signal
  `InvoiceDetailPage` already uses. Verified live as two different users, both locales, DOM-checked
  (not just a screenshot) that the match action renders nowhere.
- `category_account_mapping` loaded from Lexware's live posting categories: 8 of 10 mapped,
  account 6770 correctly left untouched pending the adviser. 2 categories (PROPERTY, COACHING)
  have no matching account in the chart at all -- flagged for Fabian, not guessed, see
  `.dev/client/open-items/2026-12-07-confirm-category-account-mapping-choices.md`. Unrelated bug
  found, not fixed: the cost-analysis CSV-import screen queries columns that don't exist on the
  live schema (`useCostAnalysisAccountMapping`/`useImportCostAnalysisAccountMapping`).
- Microsoft app permissions decoded directly from a live Graph token (independently confirmed
  twice): `roles` is exactly `Mail.ReadWrite` and `Files.ReadWrite.All` -- **no `Sites.*`
  permission at all**, not `Sites.Selected` as an earlier note assumed. `/sites?search=*` returns
  `403 accessDenied`, not an empty list. Corrects what to actually ask Robin for: add a `Sites.*`
  permission to the app registration and admin-consent it, before any per-site grant means
  anything. See
  `.dev/client/open-items/2026-12-01-run-sharepoint-site-listing-once-microsoft-credentials-land.md`.
- 37 of 38 documents stuck at `received`, investigated and confirmed expected, not a bug: every
  row untouched since ingestion (`created_at == updated_at` to the microsecond), extraction
  pipeline ran and succeeded on all of them, `workflow_status` only advances through a human
  action in the Hub. Tenant-level health also confirmed directly via `tenant_schedule_state`
  (`vanopen`: `last_status = 'ok'`, no error).
- Filing (section D / K.1), book-keeping's half: built and deployed to production
  (`book-keeping@98a4b74`, `make check` 4343 passed) -- a 4th folder level by document direction
  (`channel_root_by_direction_year_and_month`), in front of the already-existing (verified, not
  new work) year/month split. Opt-in per tenant, nothing changes for a tenant that doesn't
  configure it. **Not fully closed**: book-keeping only processes documents arriving through its
  own channels, so it has no visibility into the Hub's own commission-invoice creation --
  `01_RECHNUNGEN_EINNAHMEN` won't fill with freshly-created commission invoices without a second
  filing path built in hub-template itself. Not started; researched Eiffler's own precedent for
  this shape of problem first (`use-missing-folder-alerts.ts` in `eiffler-hubv2` -- gate the
  upload on configuration being complete, surface a dismissible warning, don't attempt-and-fail
  per document), plan not yet written.
- `check_own_company_as_issuer` (corrects the AI's unreliable `richtung` field) switched on for
  van Oepen at `rules.thresholds.check_own_company_as_issuer`. A first attempt used the wrong
  top-level path and broke the tenant's config entirely for a few minutes (caught via
  `bookkeeping reprocess --dry-run`, reverted immediately, confirmed via `tenant_schedule_state`
  that no scheduled run actually hit it -- zero real impact). Re-applied correctly. A 50-document
  dry-run to confirm the correction fires on real data was started and had not finished as of this
  write-up -- check before relying on this being fully verified.
- Two stale open items that had drifted were closed properly: the referral-date tier-year-anchor
  item and the due-date-gate-policy item, both already resolved by code/decisions above but still
  marked `new`/`open`. Four points from the 3 Dec message with no tracking file at all, now filed
  (booking text/DATEV, referrer addresses on vouchers, Microsoft permissions, the acceptance-test
  confirmation).
- `session-start` and `client-branches` skills fixed on `dev` (`11747af`), merged here (`416b7d6`):
  session-start now verifies `OPEN-ITEMS.md` against the code too, not just `STATUS.md`;
  client-branches adds a reminder to close an item's tracking in the same commit that resolves it.
  Written because several items here sat stale for days, and this file itself was one of them
  until asked directly.
- The five PropStack commission custom fields -- including the referral-date field above -- made
  visible/editable on the property form (`Verwaltung > Custom Felder > Objekte > Objektmaske`).
  They existed and synced correctly via the API, but no human at van Oepen could see or fill them
  in on a property; PropStack's own tooltip confirmed why ("Dieses Feld ist aktuell nicht in der
  Maske sichtbar... muss noch über die Verwaltung eingefügt werden"). Fixed live in PropStack
  itself (added to the existing "Provision" group, no new group created), verified two ways:
  warning icons gone on the Custom Felder admin page, and all five fields confirmed rendering
  under "Provision" on a real property (Richard-Wagner-Straße 4 / CRM-5609605). Only the
  human data-entry path changed; the sync/API side was already correct and is untouched. See
  `.dev/client/open-items/2026-12-07-propstack-commission-fields-not-visible-on-property-form.md`.
- K.4 checked properly, not assumed: 3 of the 4 fields it names were already wired into the
  payout before today (`commissionShareUserId`/`handoverBonusUserId` already override the
  recipient, `referrer_tier_from_crm` already overrides the Hub's own tier count and feeds the
  actual bonus amount, all three confirmed live in the code). Only `commission_share_model` was
  genuinely unwired. Built narrowly scoped to that one field (not the larger
  `commission_share_source`/CRM-change-detection architecture `propstack-seven-fields.md` section
  4 originally proposed, which stays documented there as deferred): it now picks which of the two
  existing payout formulas applies, falling back to the exact prior `ownLead`-based derivation
  when unset, so no existing deal's suggestion changes. A real bug was found and fixed during
  independent review before shipping, not after: the company-lead recipient fell back to
  `acquiredBy` only, never `handledBy`, which the CRM override newly made reachable with
  `acquiredBy` empty -- fixed with a regression test. Tested three ways: 23 unit tests, lint and
  typecheck clean, and live in the browser against a real deal with a temporary test value
  (reverted immediately after, same for the briefly-enabled `bonuses.suggest` flag used to see
  it render). Committed on `dev` (`3069afd`), merged here (`2d79077`).
- K.4's deferred follow-up built the same day, not left for later: an empty
  `commission_share_user` now suppresses the share bonus entirely once a property is CRM-driven
  (`commissionShareModel` set), instead of falling back to deriving a recipient from
  `handledBy`/`acquiredBy` -- exactly Fabian's own 23 Nov answer, "An empty field means no share;
  the Betreuer does not step in". A deal with no CRM signal at all (`commissionShareModel` still
  null) is unaffected, same backward-compatible pattern as the rest of this field. The `notary`
  (handover) bonus stays unaffected too, confirmed by a dedicated test -- it's a separate CRM
  field for a separate bonus type. 4 new tests (27 total in `bonuses.test.ts`), lint/typecheck
  clean, and verified live in the browser on the same real deal (property CRM-5609605,
  `commission_share_model: "ten_percent_no_cost_deduction"`, `commission_share_user_external_id:
  null`): "Bonuses for this sale" showed exactly 1 bonus (Handover, €500.00, Joana Rose), no Share
  bonus. Test value and the `bonuses.suggest` flag reverted immediately after. Committed on `dev`
  (`5c5c97e`), merged here (`476542b`). See
  `.dev/client/open-items/2026-12-07-wire-commission-share-model-into-payout.md`.
- Referrer addresses on Lexware vouchers (M.2) checked properly, not assumed: live data showed 13
  paid referrer bonuses, 12 distinct referrers, 11 with a complete address and 1 (Lukas Schneider)
  without. Split the ask in two: the 11 existing Lexware vouchers can't be fixed from the Hub at
  all (every referrer has `accounting_external_id = null`, no link to any Lexware voucher exists,
  since Ayla entered them by hand) -- the handoff list of names+addresses is in
  `.dev/client/plans/features/referrer-addresses-on-lexware-vouchers.md`. The missing one was built
  as a real, general Hub feature: a new per-referrer notification item
  (`useReferrersWithMissingAddress()` in `src/data/deal-referrer-bonuses/deal-referrer-bonuses.ts`,
  wired into `useNotificationItems()`), following the bell's existing conventions exactly (same
  per-record pattern as assigned receipts, same toggle/settings-page wiring, no new dismiss
  mechanism since it self-clears). Tested live against real production data (Lukas Schneider's
  real, still-empty address, no test writes needed): the notification appeared on `/notifications`
  and linked correctly to his real customer page. Typecheck, lint, `npm run build` all clean.
  Committed on `dev` (`63485f8`), merged into `van-oepen`, pushed to `origin/van-oepen` and
  mirrored to the client's own deployed repo (`van-oepen-repo/main`), `9518200..01cece3`.
  Re-verified after deploy, directly on `vanoepen.vercel.app` (not just localhost): the
  notification, the bell dropdown, the link to Lukas Schneider's real customer page, and the new
  "Referrer missing an address" settings toggle all confirmed live.

## Implemented, 8 Dec

- Fabian's 8 Dec 10:36 message (1.1-1.3, documents-without-a-company and `private_hold`) answered
  in full and verified live: nothing blocks an unassigned document by default (it's visible,
  markable not-relevant; `requireCompanyBeforeFinalApprove` exists as an unused lever);
  `private_hold` is real Postgres RLS but nothing yet sets it automatically; two counter-example
  documents remain genuinely unexplained after exhausting code/data/triggers, reported as such. See
  `open-items/2026-12-08-documents-without-a-company-ux-and-private-hold.md`.
- Acted on that same evening, not just documented: added "Lea van Oepen"/"Robin van Oepen" as
  active Private aliases live via the real Company > Private tab, then dry-ran and committed
  `bookkeeping reprocess` against the 13 real documents addressed to Lea. Result, verified by
  direct query: 12 of 13 now have `private_hold = true`. The 13th (an Amazon order confirmation,
  not an invoice) has the private name only in free running text, not in any of the three
  structured fields `_private_party_named_on()` checks -- a genuine, narrow resolver gap, not a
  reprocess failure, left unpatched deliberately since it's shared book-keeping code (a `dev`-first
  change, not a one-off). That one document needs the manual "Private person -> Unassigned"
  assignment instead. **Superseded 9 Dec, see below**: the 13th document was in fact assigned by
  hand since this was written, and one of the original 12 (Lea's Logitech-mouse invoice) was
  reverted back to not-private on 9 Dec -- it was genuinely a company purchase, Fabian's own later
  correction, confirmed independently against the invoice's own OCR text. 12 private_hold documents
  is the current, correct count, not 13 or "12 of 13".
- Fabian's 8 Dec 16:17 message (tax adviser confirmations: account 5900, net calculation, referrer
  declaration form) filed and worked through; the net/gross judgment call on the referrer credit
  note is now fully closed, only the Lexware sequence number is still outstanding.
- Company address (3.4/4.2) filled live via the real edit UI, not SQL
  (`Kirchhellener Straße 12, 46236 Bottrop, DE`). Caught and fixed a real gap while doing it: the
  country field was free-text; replaced with a real searchable picker (`src/lib/data/countries.ts`,
  `Combobox` + native `Intl.DisplayNames`, no new dependency) plus a backend
  `companies_address_country_code_format` check constraint. Re-verified live on
  `vanoepen.vercel.app` after the Vercel deploy: the edit panel renders the new picker, not the old
  input.
- Nicole Kemmerich (4.1) moved from Managing director to Broker via the Team screen UI, confirmed
  in the activity log.
- SharePoint filing structure (D.1/D.2/D.5): re-audited from scratch against Fabian's own literal
  3 Dec spec text, found the previously-"done" work badly out of compliance on both halves, rebuilt
  properly. Book-keeping side: 4 live `tenant_settings.config` changes via the safe
  backup/diff/write procedure (`storage.filing_targets`, `storage.names_tried_on_a_clash`,
  `storage.filing_target_settings.direction_folders` -- caught and fixed my own backwards mapping
  before testing -- and `rules.thresholds.check_own_company_as_issuer`), live-tested via the real
  `bookkeeping run` CLI against two real uploaded documents, both directions independently
  Graph-verified. Hub side: fixed a real silent-failure bug (wrong config path, check ran before
  the claim step so a thrown error had nothing to attach to) and added the `referral_credit`
  direction exception; built, live-tested and then deliberately reverted a "recognize my own
  crashed upload" mechanism once it was clear book-keeping's own proven `_file_it`/`_counted_up`
  rule has no such exception, mirrored that instead. Committed on `dev`, merged into `van-oepen`,
  deployed and independently re-verified (two real directions, a true cross-invoice collision, a
  crash-then-retry). Later the same evening, closed Fabian's specific 3.1 ask too: created one
  empty test root folder via the Graph API, picked it in the real company's own edit screen (the
  real picker, confirming it reads live from Graph), ran one real outgoing-invoice row through the
  real deployed `outgoing-invoice-filing` function (not book-keeping's CLI, and not a synthetic
  harness), and confirmed via a direct Graph call afterward that `01_RECHNUNGEN_EINNAHMEN/2026/
  12_2026/` -- which did not exist beforehand -- was built automatically with the file correctly
  inside it. Fully cleaned up after (SharePoint folder deleted, DB rows deleted, storage object
  deleted, company binding reverted to the real production folder, confirmed). Still open:
  `Sites.Selected`-alone unproven (this test used the existing multi-permission token), D.5's
  collision counter not live-tested on book-keeping's own channel side. See
  `open-items/2026-12-03-build-the-filing-end-to-end-sharepoint-folder-structure.md`.
- Closed a real race condition in `create_deal_invoices`: no lock between reading a deal's approval
  status and writing the invoices/status, so two near-simultaneous calls could both pass the check
  and each create a full duplicate commission-invoice set, auto-pushed to Lexware. Fixed with
  `for update` on the initial read (`supabase/schema/0119`), verified live via `supabase db dump`
  that the deployed function body has it, not just the migration file.
  See `decisions/D-011-refuse-a-missing-vat-rate-instead-of-defaulting-it.md` and neighbouring
  D-012/D-013 for the due-date-gate history this sits next to.
- Team screen: found and filled an entire missing `team.delete.*` i18n namespace in both locales
  (not just the one reported tooltip) -- dialog title/description, the attached-records warnings,
  buttons, toasts. Verified live in both languages.
- Buyer-invoices-wrong-due-date and KMAG-DATEV-double-booking items re-investigated properly: the
  due-date bug is real but already fixed by the 25 Nov migration; the KMAG question resolved to the
  `create_deal_invoices` race above (not KMAG-specific), archived. The buyer-invoices item's real
  blocker is a question drafted 1 Dec for Fabian that was never actually sent -- still unsent.
- Pushed: `dev` and `van-oepen` to `origin`, `van-oepen` mirrored to the client's own deployed repo
  (`fabiantscheu-ship-it/vanoepen.git`, `main`). Confirmed live on `vanoepen.vercel.app` by direct
  browser check (company address and the new country picker both render correctly from production).

## Implemented, 9 Dec

- Incoming invoices: the "Company missing" KPI card and the "14 invoices have no company" banner
  disagreed. Root cause, confirmed live: all 14 (now 12, see below) were `private_hold` documents;
  `invoice_queue_kpis()` already excluded them, the plain list/banner (`applyDocumentsFilter`) and
  the older `invoices_kpis()` RPC did not. Fixed both (generic, template-wide, `dev` first) to
  exclude `private_hold` by default, the same rule everywhere. Committed, merged, pushed, confirmed
  live on `vanoepen.vercel.app`.
- Incoming invoices: the URL carried all seven filter defaults even on a bare, unfiltered load, and
  every queue-card click/filter change rewrote them back in. Fixed in two places (`dev` first):
  `validateSearch` now strips defaults on read, and every write site (`setSearch`, the queue cards'
  `targetSearch`) now runs through `carryListSearch` before reaching the address bar. Verified live:
  bare load is a clean URL, a single filter produces exactly one query param.
- Incoming invoices: the "Filters" popover silently did nothing for four of its fields (document
  type, payment, traffic light, the private-person filter) -- each field's internal `key` did not
  match the actual search-state property name the popover's Apply button writes by. Renamed all
  four keys to match. Verified live in both EN and DE: picking "Not assigned yet" under "Private
  post: person" now correctly filters to the private documents, where before it silently did
  nothing.
- Incoming invoices: moved the active-filter-chip row to read against the "Showing X-Y of Z" line
  in the loaded list view (kanban/loading/error states keep the old position, they have no such
  line to anchor to).
- Found and fixed a real privacy gap, not just root-caused it: all 13 (then 14, see above) private
  purchases were in fact filed into the shared company SharePoint archive, same folder as every
  ordinary document -- confirmed `document_files.role = 'filed'` rows existed for all of them with
  real SharePoint ids. Not a code bug: `receipt_store.py`'s `pending_publication()` already has
  `and not i.private_hold`, confirmed by reading the source. The 13 were filed at 10:00 on 8 Dec,
  four hours before that afternoon's private-alias reprocess flagged them at 14:02 -- the guard had
  nothing to block at filing time. Fixed live: deleted all 13 SharePoint copies via a direct Graph
  call, verified gone with a follow-up GET (404 on every one), and soft-deleted the matching
  `document_files` rows with a clear reason. The original copies in the Hub's own storage were
  never touched.
- Reversed Fabian's own 8 Dec instruction on Lea's document (`104d45d7`), per his later correction:
  he had counted the private documents without reading them; the recipient line in fact names both
  Lea and "Immobilien van Oepen GbR" together, a genuine company purchase, not personal. Verified
  independently against the document's own OCR text before touching anything, not taken on his word
  alone. Reverted live: `company_id` back to IVO, `company_code` back to "IVO" (a separate stored
  column, caught after the first patch left it at "NZO"), `private_hold` back to `false`,
  `company_assignment_source` set to `"human"`. Robin's Canva document needed no change, it was
  never touched in the first place.
- Found and cleaned up a leftover test document (`da059389`, "Vattenfall Energievertrieb GmbH",
  addressed to the Northwind demo company): one of this session's own earlier test uploads, not a
  real client document. Soft-deleted and marked not relevant.
- `companies.filing_folder`/`outgoing_invoice_filing_folder_id` (Fabian's 8 Dec-morning "filing
  folder is empty" claim): both genuinely stale/dead, confirmed via his own follow-up correction --
  the real destination (`outgoing_invoice_filing_binding` etc.) was already set on the 8th, before
  he even sent that message. No action needed there.
- The real SharePoint destination is changing again, this time off the current site entirely:
  Robin's actual archive lives in his personal OneDrive, and the current destination (the root
  "Kommunikationswebsite" site) was neither place the client meant. Decided (Fabian, not us): the
  archive moves to the real team site "Immobilien van Oepen GbR". Robin is making the move himself;
  explicitly told not to change anything until he confirms it is done. `channel_folders` (one row
  per channel) is the table that actually decides where an incoming document files, confirmed by
  reading `channel_root()` directly: it never touches `channels.settings`. It is Hub-editable --
  `src/components/inbox/filing-destination-section.tsx`'s own Save button writes it directly, live
  since 8 Dec, gated behind `sources.filing_destination` (confirmed live and granted to every real
  role on this tenant). The outgoing side is the same: the company's own edit screen writes
  `outgoing_invoice_filing_binding` directly. Once the new folder exists, Fabian or Robin can point
  both destinations there themselves, from the Hub, no database change needed from us. The Hub
  auto-builds year/month/direction subfolders but never the top-level root folder itself, that
  still has to be picked by hand on the new site. Full account in
  `open-items/2026-12-03-build-the-filing-end-to-end-sharepoint-folder-structure.md`.
- Added a new script, `scripts/db/check-migration-drift.sh` (generic, `dev` first): fails loudly
  when a client's live migration state disagrees with what's in `supabase/migrations/`, the same
  bug class as D-014/D-015/D-016, now something that can be checked in one command instead of
  reading `supabase migration list`'s two columns by eye. Tested clean against van Oepen (108
  migrations, no drift).
- Replied to Fabian covering both his messages from today, see
  `conversation/2026-12-09-1857-reply.md`.

## In progress

- §4.4's PropStack half (a new custom field vs staying Hub-native) still needs Fabian's decision
  -- PropStack has no field for this anywhere, confirmed live across all six custom-field
  categories, not just Objekte.
- The Hub-side outgoing-invoice filing path, Phase 1 (visibility, not the real upload) is now
  live and verified for van Oepen -- see `.dev/plans/features/outgoing-invoice-filing.md`. Built
  properly: the picker was first attempted as a plain text field, corrected after a client contact
  pointed at a working reference already live in a sibling client's repo (`mayestate2`) and that
  pattern was ported instead (site Combobox, then a folder tree picker inside that site's
  document library). Two real bugs found and fixed after that: the view-mode row and the picker
  rendered for every client regardless of the feature flag (now gated on
  `can(PERMISSIONS.outgoingInvoicesSharepointFiling)`, same as the dashboard warning already was),
  and the SharePoint site list's error text said only "Loading failed." (now plain language:
  access usually isn't set up yet, an administrator needs to grant it). The company edit dialog's
  header/footer were also fixed to stay fixed while only the body scrolls, instead of the whole
  dialog including the Save button scrolling off screen. Committed on `dev` (`a8d6f28`), merged
  here, pushed to origin and to the client's own deployed repo (`vanopen@9518200`). Live feature
  flag currently `true` for van Oepen. **This bullet was stale**: Phase 2 (the actual SharePoint
  upload) was in fact built and live-tested on 8 Dec, not "still not started" -- see
  `.dev/plans/features/outgoing-invoice-filing.md` and the 8 Dec section above. As of 9 Dec the
  whole destination is changing again regardless, see the new filing section above -- whatever is
  connected now is moving to a different SharePoint site, Robin doing the move himself.
- The 50-document dry-run verifying `check_own_company_as_issuer`'s real effect: finished and
  confirmed correct. 36/36 re-read, 0 failed; 4 documents carried `relevance verdict: review
  (outgoing invoice (own company is the issuer) -- not this pipeline's job)`, exactly the
  richtung-correction behaviour intended.
- Remaining K-list items genuinely blocked, not just slow: all three referrer-credit-note judgment
  calls are now fully answered and built (9 Dec, per-year counter live, confirmed exactly right by
  Fabian) -- archived, see `open-items/2026-12-04-confirm-three-judgment-calls-on-the-compliant-
  referrer-credit-note.md`; two referrers on one property (explicitly after go-live, not before).
  The SharePoint filing move is no longer blocked on a Microsoft permission -- it is blocked on
  Robin physically moving the archive folder to the new site, see the 9 Dec section above. K.4's
  field-wiring is no longer in this list, see Implemented above.

## Known issues

- `outgoing_invoices_lexoffice_push` has no demo guard. Walking the commission practice flow to
  its last step sends a real, undeletable Lexware invoice, already happened once (a real
  €21,241.50 invoice for "TEST Buyer").
- The invoices-paid leg of the costs-closed gate is untested live: no live deal has all
  commission invoices paid yet, and creating one risks the same real-invoice problem above.
- Nicole Kemmerich's admin role traced to initial setup, not a mystery grant -- see
  `.dev/client/open-items/2026-11-27-where-did-nicole-kemmerichs-admin-role-come-from.md`.
- Resolved, 30 Nov 2026: book-keeping does not run `date_type_issuer` naming for van Oepen.
  Checked book-keeping's own code directly -- it reads `public.filename_settings` straight from
  the tenant's own Hub database (no separate admin-registry lookup needed, an earlier note saying
  otherwise was wrong), and van Oepen's live value is `code_and_amount`, the default, never
  changed. See
  `.dev/client/open-items/2026-11-27-does-van-oepen-book-keeping-tenant-run-date-type-issuer-naming.md`.
- The "four real test Lexware invoices" was really 18, found by checking Lexware itself directly
  (not just the Hub's DB, which showed nothing since the Hub-side rows were already deleted):
  15 voided ("TEST Buyer"/"TEST Seller", RE202611-0174 to -0188, over €100,000 combined -- these
  cannot be deleted, only voided, already are, nothing further possible) and 3 open drafts
  (RE202611-0196/0197/0198, €1,190.00 each). The 3 drafts were deleted directly in Lexware, 30 Nov
  2026, confirmed by the Entwürfe count dropping from 3 to 0. See
  `.dev/client/open-items/2026-11-16-clean-up-four-real-test-lexware-invoices.md`.
- `planning/mayestate2/` was found tracked on the shared `dev` branch itself, a different
  client's name in the shared codebase, against that `CLAUDE.md`'s own hard rule. Flagged here
  since it was found from this branch, not acted on, belongs to the separate shared-`dev`
  migration pass.
- Checked every point of Fabian's 1 Dec weekend-answers message against the live code, not
  assumed: A2 (`bonus_settings.referrer_reduces_broker_basis`) and B3/B6 (the tier-field
  resolution and dual-recipient payout) are real builds, not toggles -- the settings/fields exist
  but the calculation code never reads any of them, confirmed by a direct grep returning nothing.
  D8 (catch-all category 6300, visibly flagged) does not exist either -- `apply_assignment_rules()`
  does nothing when no rule matches, no fallback, no flag, confirmed by reading the function.
  D9 (tax rate from the document, never the category) is already correct and always has been --
  `assignment_rules` only ever matches on supplier/company/property/reference, never category,
  confirmed in the schema. Recovered the exact original "due-date gate" case (F) from this
  session's own 27 Nov notes rather than guessing: block invoice creation until a due date is
  known, vs leave it to the reminder job -- still genuinely undecided, and today's default
  behaviour (nothing blocks) is already "leave it to the reminder". Corrected two stale items on
  Fabian's own list: `RE202611-0188` is the already-voided TEST Seller invoice, not a new bug;
  `payment_term_label_buyer`/`_seller` are both filled live, not empty. Full write-up with every
  code excerpt: `.dev/client/history/deliverables/weekend-answers-verified.html`/`.pdf`.
- Reconciled `.dev/client` against Fabian's 7 Dec 19:42 message and a concurrent session's own
  commits, 7 Dec 2026 evening: several open items were stale because a session had committed
  filing work (7 commits, 16:01-19:15) without updating tracking in the same pass -- the real
  production company already has a SharePoint site/folder connected (not blocked on Microsoft
  anymore), contradicting what the filing open item still said. Fixed what was still actually
  open from his message: referrer credit note built and applied live as net-not-gross
  (`20261207130000_referrer_credit_note_amount_is_net.sql`), company-address fields confirmed
  editable (nothing to build), mailbox ingestion confirmed read-only (checked `book-keeping`
  directly -- `mark_read()` never called, `on_outcome` is a deliberate no-op), the duplicate
  "Buchhaltung" role label traced to live `public.roles` data (not a code bug -- the i18n keys
  were already distinct) and fixed directly. Found and fixed a second recurrence of D-014's
  pattern (migration tracked as applied but its DDL never ran): `outgoing_invoice_filing_folder_id`
  showed "up to date" in `supabase db push --dry-run` but the column didn't exist live; recovered
  with `migration repair --status reverted` + `db push --include-all`, now live -- see
  [D-015](decisions/D-015-migration-tracked-as-applied-but-ddl-never-ran-outgoing-invoice-filing-folder-id.md).
  Still open: the credit-note sequence number (owed by Fabian), commission-category mapping
  (4560 vs 4400, waiting on the bookkeeper), the Hub's own commission-invoice filing path (not
  built), and confirming the SharePoint connection survives `Files.ReadWrite.All` removal.

## Implemented, 10 Dec

- Filing-failure visibility: `filing_failures` table + `mark_sharepoint_filing_failed`/
  `mark_sharepoint_filing_resolved`/`acknowledge_filing_failure`, built on `dev` (ported from
  another tenant's own proven implementation after checking all 10 tenants book-keeping knows
  about, not assumed from this client alone), merged into `van-oepen`. **Proven end to end through
  book-keeping's own real pipeline run** (`cli.main run`, not by calling the mechanism directly) --
  a forced failure recorded correctly with the full destination and filename (reason string
  enriched in book-keeping's `publishing.py` so all 4 of Fabian's requested fields are captured, not
  2), confirmed rendering in the real deployed Hub UI, resolved by hand through that real UI as a
  real authenticated user, fully cleaned up afterward including the secondary `filing_attempts`
  table missed on a first pass. `filing_attempts` itself (book-keeping-owned, zero Hub read path,
  keeps no history -- deletes on resolution) is the direct answer to Fabian's "does it record
  somewhere I cannot see" question. book-keeping's actual connecting role confirmed safely
  (`postgres`, bypasses grants entirely). Migration history repaired so git and the live database
  agree. See `.dev/client/plans/features/filing-failure-visibility.md` for the full account.
  One real incident during testing, caught and fixed same-session: a test briefly left the real
  `hub_upload` channel's filing destination invalid in production -- confirmed no real document was
  affected, restored immediately, named explicitly to the client rather than quietly fixed.
  Remaining: the same proof against the *switched* destination specifically, once Robin confirms
  the move -- not the mechanism itself, which is now fully proven.
- `channels.settings`'s filing-related keys marked via schema comment as display-cache-only, not
  configuration -- resolves the "which table is actually authoritative" confusion that drove
  several of Fabian's messages this week.
- Channel filing-destination changes (which site/folder a document gets filed into) now logged to
  the existing `change_history` audit trail (`useUpdateChannel`/`useSaveChannelFolders` had
  imported the helper months ago and never called it) -- the exact kind of unaudited change that
  caused the private-document exposure incident now leaves a trail.
- Filing-failure card reworked: the raw pipeline reason is no longer shown inline on the document
  (no engine/developer text on a Hub screen); a link takes a person to the activity log instead,
  which gained a detail dialog and URL-driven deep links to support it. A real bug found in the
  process -- a cast inside the log's own search filter is not valid in PostgREST's embedded
  logic-tree syntax, which broke the Changes tab's search entirely, not just document-id lookups --
  fixed with a guarded exact match instead.
- A genuine "Retry filing" action built for incoming documents, scoped to the single-target
  `channel_root_by_direction_year_and_month` strategy only (the two-target `company_library`
  strategy would mean re-implementing a second piece of book-keeping's own routing logic here, a
  real duplication risk, refused deliberately). New edge function
  (`supabase/functions/incoming-document-filing`), gated behind a new off-by-default permission,
  client-side feature-gated to match. Any skip or failure reports a plain message; the raw reason
  never reaches a toast. Live-tested on van Oepen: the "already filed" self-heal path and the
  "unsupported naming convention" skip path (van Oepen has a custom naming convention configured,
  so the real upload path is not reachable here by design -- confirmed, not assumed).
- A filed-success badge added to the document header, same pattern as the existing Lexware "sent"
  badge -- until now a successful filing was invisible, only a failure ever showed anything.
- **Real bug found and fixed in the self-service site/folder picker**
  (`src/components/inbox/filing-destination-section.tsx`): `onSiteChange` discarded the real Graph
  site id and stored only the URL's hostname, which every SharePoint site on a tenant shares, so
  picking a different site silently fell back to the tenant's default site instead of the one
  actually chosen. This meant Fabian/Robin could not actually have self-served the team-site switch
  today, despite the screen existing and looking connected. Confirmed live by reproducing it against
  the real new team site, then fixed, merged, pushed to `dev` and `van-oepen`, both origin and the
  client's own repo.
- Derisked the pending site switch directly rather than only reasoning about it: pointed the real
  `hub_upload` destination at a disposable test folder on the real new team site, ran the real
  book-keeping pipeline against a disposable test document, confirmed via the resulting
  `document_files.web_url` that it filed correctly on the first try, then fully reverted the live
  binding and settings back to the original value and cleaned up every other trace. One leftover:
  a single test file on the new site's own default folder could not be deleted from here (Graph
  credentials are encrypted, not decryptable without the server-side key) -- harmless, clearly
  named for deletion by whoever has access.
- Replied to Fabian, 19:54 (`.dev/client/conversation/2026-12-10-1954-reply.md`): covers all four
  points of his 10:47 message plus the final-validation flag, states plainly that the filing
  mechanism itself is proven (including against the real new site, not just reasoned about), and
  that the one remaining step depends on Robin's folder, not on anything left to build here.

## Implemented, 11 Dec

- Pre-handover test-document cleanup (go-live 16:30 today), verified against the live database
  before acting rather than assumed: every row named in the briefing (`TEST-DEC9-4471` x2,
  `test-filing-structure(.pdf|-eingang.pdf)` x2 dated 2027, `sample-invoice.pdf` /
  `sample-invoice (7).pdf`, and all five no-issuer/no-number/no-amount rows) was already
  soft-deleted (`deleted_at` set) by an earlier pass -- zero new soft-deletes needed. **Corrects
  the 9 Dec note above**: the Vattenfall/Northwind document (`da059389`) had been soft-deleted and
  `not_relevant_at` set, but the 9 Dec fix was a direct SQL `UPDATE` against those flag columns
  only -- it never set `workflow_status` (left at `received`) or `updated_at`, and wrote no
  `document_history` row, unlike either real mutation hook
  (`useSoftDeleteDocument`/`useSetNotRelevant` in `src/data/documents/documents.ts` and
  `src/data/review/review.ts`). That is almost certainly why it still read `received` when opened
  directly, even though `deleted_at is null` already excluded it from every real list/view
  (`v_documents_list` → `v_documents_search` → `v_documents_review`, and `invoice_queue_kpis()`).
  Fixed to match the real mechanism: `workflow_status` set to `not_relevant`, `updated_at` bumped,
  two backfilled `document_history` rows (`deletion`, `not_relevant` with
  `previous_workflow_status: 'received'`). Verified none of the twelve rows across all groups
  appear in `v_documents_list`/`v_documents_review`/`invoice_queue_kpis()`. No ambiguous rows found
  in the no-issuer/no-number/no-amount group -- all five were empty test uploads, soft-deleted
  within minutes of their own creation. No code touched. Full detail in
  `.dev/client/open-items/2026-12-11-clean-up-test-documents-before-handover.md`.

## Implemented, 11 Dec

- `direction_folders` hyphen fix (go-live-day acceptance item #1, Fabian's 14:04 briefing section
  1): `storage.filing_target_settings.direction_folders` on tenant `vanopen` corrected from
  `01_RECHNUNGEN_EINNAHMEN`/`02_RECHNUNGEN_AUSGABEN` (underscore) to
  `01_RECHNUNGEN-EINNAHMEN`/`02_RECHNUNGEN-AUSGABEN` (hyphen), matching the client's own existing
  SharePoint folders exactly; the eingang/ausgang-to-folder-number assignment itself was already
  correct, only the separator changed. Changed both the client's own `tenant_settings` row (the
  one that actually wins) and the admin registry's `tenant_config` row (via
  `admin_save_tenant_config`, per book-keeping's own `tenant-settings` skill), following its full
  safe read/backup/diff/write/verify procedure. Verified via the real loader (effective value now
  hyphenated), via a direct diff against before-snapshots (only the two hyphen characters moved,
  nothing else in either row), via all ten tenants in the admin registry still composing cleanly,
  and via a read-only call to the real registered `channel_root_by_direction_year_and_month`
  function against the real `channel_folders` binding for `email_imap` -- `eingang` resolves to
  `02_RECHNUNGEN-AUSGABEN/2026/12_2026`, `ausgang` to `01_RECHNUNGEN-EINNAHMEN/2026/12_2026`, both
  matching the client's real folder names. No Graph call made, nothing filed, no document touched.
  `channel_folders`/`companies` site/folder bindings untouched (Fabian's own today). See
  `open-items/2026-12-11-fix-direction-folders-hyphen-naming.md` for the full before/after and
  verification detail.
