# Status

Last updated: 2026-12-03. Originally migrated from this worktree's own
`planning/communication/sessions/` log on 2026-11-30; entries below that date reflect session
state through 2026-11-30 and were not re-verified when later entries were appended. Verify
against the actual code before relying on any line here.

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
  Preis" field stayed blank, confirming the API still can't write it (see DECISIONS.md). Not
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
  second sync. Regression test added. Deployed (Edge Function). See DECISIONS.md.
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
  for. See DECISIONS.md.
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
  `.dev/client/plans/features/referrer-bonus-tier-stage-settings.md`. See OPEN-ITEMS-ARCHIVE.md.
- Confirmed, 30 Nov 2026: "four required fields, not seven" is already correctly built.
  `UNMAINTAINED_CRM_FIELDS` in `src/components/commission/unmaintained-crm-fields.ts` is exactly
  `purchase_price`, `notarised_on`, `buyer_rate`, `seller_rate` -- no living area, no room count.
- §4.4's Hub-native half built and verified live, 1 Dec 2026: `deals.purchase_price_due_date`,
  entered by hand next to Purchase price on the deal details tab. A real bug was found testing
  it end to end on a real deal -- `save_deal()` silently dropped the value on every save, since
  that RPC lists its writable columns explicitly and was never updated for the new one. Fixed on
  `dev` (migration `0103`), merged and applied live. See
  `.dev/client/plans/features/purchase-price-due-date-propstack.md` for the full test record.

## In progress

- §4.4's PropStack half (a new custom field vs staying Hub-native) still needs Fabian's decision
  -- PropStack has no field for this anywhere, confirmed live across all six custom-field
  categories, not just Objekte.

## Known issues

- `outgoing_invoices_lexoffice_push` has no demo guard. Walking the commission practice flow to
  its last step sends a real, undeletable Lexware invoice, already happened once (a real
  €21,241.50 invoice for "TEST Buyer").
- The invoices-paid leg of the costs-closed gate is untested live: no live deal has all
  commission invoices paid yet, and creating one risks the same real-invoice problem above.
- Nicole Kemmerich's admin role traced to initial setup, not a mystery grant -- see OPEN-ITEMS.md.
- Resolved, 30 Nov 2026: book-keeping does not run `date_type_issuer` naming for van Oepen.
  Checked book-keeping's own code directly -- it reads `public.filename_settings` straight from
  the tenant's own Hub database (no separate admin-registry lookup needed, an earlier note saying
  otherwise was wrong), and van Oepen's live value is `code_and_amount`, the default, never
  changed. See OPEN-ITEMS.md.
- The "four real test Lexware invoices" was really 18, found by checking Lexware itself directly
  (not just the Hub's DB, which showed nothing since the Hub-side rows were already deleted):
  15 voided ("TEST Buyer"/"TEST Seller", RE202611-0174 to -0188, over €100,000 combined -- these
  cannot be deleted, only voided, already are, nothing further possible) and 3 open drafts
  (RE202611-0196/0197/0198, €1,190.00 each). The 3 drafts were deleted directly in Lexware, 30 Nov
  2026, confirmed by the Entwürfe count dropping from 3 to 0. See OPEN-ITEMS.md.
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

## 2026-12-01, catch-all category 6300, built and deployed

D8 (the bookkeeper's catch-all category, flagged when no rule matches) is built and live.
`apply_assignment_rules()` fell through silently when nothing matched; it now falls back to the
existing `is_catchall` category ("Sonstiges", already mapped to Lexware's own account) with
`cost_category_source = 'catchall'`, a new, distinct value, not folded into `'ai'`. The
invoice-detail page's existing source badge picks this up automatically, now shown in amber with
its own label. Verified live with a rollback-safe transaction: an uncategorised test document
gets the catch-all correctly; a human-set one stays untouched. Built on `dev` first (shared code),
merged into `van-oepen`, migration applied live. Not built: a list-view filter to find every
catch-all document at a glance, no existing filter mechanism to extend, flagged as a follow-up
rather than guessed at. Full detail: `.dev/client/plans/features/catchall-category-flagged.md`.

## 2026-12-01, referrer fee before the broker's share, built and pushed

A2 (the referrer fee deducted before the internal commission share) is built, unit-tested, and
pushed. `suggestBonuses()` now reads `bonus_settings.referrer_reduces_broker_basis` and deducts
the deal's own referrer bonus before either the 10% or 50% model works out its share, with a new
breakdown line showing the deduction. A toggle for the setting is in the admin dialog. The
setting itself stays off live, nothing changes for anyone yet. Fabian's worked-example ask could
not be fulfilled on a real deal, checked every one of the 12 real referrer deals, none has a
scenario where the percentage share actually applies, so the two conditions have never overlapped
in the real data. Reported honestly rather than invented. Full detail:
`.dev/client/plans/features/referrer-reduces-broker-basis.md`.

## 2026-12-01, realised price back to PropStack, the precedent question is resolved

Checked Living Immo's own code directly (a separate repo, Airtable + PropStack, different stack
than this Hub) rather than wait on a conversation. Found every call site that writes a PropStack
custom field back, ten of them, across `propstack-writeback`, `lexoffice-webhook`,
`lexoffice-reconciliation`, `lexoffice-invoice-create`, `deal-status-engine`,
`commission-split-save`, `propstack-reconciliation-sync`. None of them writes a price, only an
invoice number, an invoice-sent date/flag, a handling-status summary, or a commission-split
summary. Living Immo only ever reads `sold_price` from PropStack, same as this Hub already does.
So there is no existing pattern for writing a realised price back to PropStack to copy, which
removes the original reason to wait before building it for this client. Whether to actually build
the write-back now is still open, not started, and is a separate decision from this finding. Full
record: `.dev/client/history/sessions/2026-11/2026-11-30-no-precedent-for-realised-price-writeback.md`.

## 2026-12-02, referrer fee before the broker's share, calculation verified against synthetic data only

Followed up on the 1 Dec entry above. Built a disposable local Supabase stack (`van_oepen`, ports
57321-57329, torn down separately from the live project) seeded with one synthetic deal (€300,000
purchase price, 3% seller fee, a fixture €2,000 referrer bonus) specifically to exercise the
`referrer_reduces_broker_basis` deduction end to end in the browser, something no real deal
currently allows (see 1 Dec entry: none of the 12 real referrer deals has both an active referral
and a percentage-based share at once). With the setting switched on in the local Bonus rules
panel, the bonus breakdown correctly showed Net commission €9,000.00, Referrer fee -€2,000.00,
Costs -€0.00, Fixed office fee -€1,500.00, Share 50%, Your bonus €2,750.00 -- matches
(9000-2000-1500)*50%=2750 exactly.

**The limitation stands**: this proves the calculation logic is correct, it does not satisfy
Fabian's "worked example on a real deal" ask, because the data behind it is synthetic, created on
a throwaway local database, never touched by the client or by Lexware. Nothing here changes what
is owed to Fabian -- the real-deal example is still blocked until a real deal exercises both
conditions, or he decides synthetic verification is enough to go live without one. Open item
updated with this finding: `.dev/client/OPEN-ITEMS.md`'s "build referrer_reduces_broker_basis end
to end" entry.

## 2026-12-02, referrer_tier Hub-default/PropStack-override, built and verified against synthetic data only

Built: `deal-referrer-bonus-card.tsx` now reads `properties.referrer_tier_from_crm` (added to the
deal query's property select) and uses it instead of the Hub's own `referrer_bonus_tier()` result
whenever it is set, matching the client's confirmed rule exactly. When PropStack's value differs
from what the Hub would have calculated, the Hub's own number shows struck through underneath the
value actually in use, so an override is always visible rather than silent. Verified live on the
same local throwaway test database as the item above, with a fixture tier value, since
`referrer_tier_from_crm` is still null on every real property (same blocker as the "build the
seven PropStack fields" item: nobody has created the PropStack field definitions yet). Lint and
typecheck clean.

## 2026-12-02, internal share / handover bonus to a different person, built and verified against synthetic data only

Found before building anything: two mechanisms exist, and only one already worked.
`deal.acquired_by`/`deal.handled_by` already produced the client's exact example (lead owner gets
the share, handler gets the handover bonus, to two different people) whenever a deal is not "own
lead" -- nothing new needed there. But `commission_share_user_external_id`/
`handover_bonus_user_external_id`, the two fields Fabian actually named, were not wired into
`suggestBonuses()` at all, same "synced but unused" gap as `referrer_tier` was -- which matches
what the 1 Dec PDF reply already told him (point 6: "not yet built... as part of that same piece
of work" as point 3).

Built that promised piece of work: `BonusDealFacts` gained `commissionShareUserId`/
`handoverBonusUserId`, resolved from the property's PropStack external ids via
`app_users.crm_external_id` (same match pattern as `0049_agent_commission_report.sql`'s agent
report). When set, they override who the own-lead share, company-lead share, and handover bonus
go to. 4 new unit tests (`bonuses.test.ts`, 18/18 passing), lint/typecheck clean, verified live on
the local throwaway database -- setting the commission-share field on a test property correctly
moved the "Share (own job)" suggestion from one fixture employee to another.

Same limitation as the item above: proven against fixture data only, both fields are still null
on every real property, same root blocker (PropStack field definitions don't exist yet).

## 2026-12-02, two referrers on one property, costed, not built

Per the client's own instruction ("cost it, don't build on spec"), read the real schema and code
rather than estimate from memory. PropStack side needs no change, confirmed live 30 November that
a second referrer contact can already be added on a property today. The Hub side is single
end to end: one `referrer_customer_id` column on `deals`, one unique-active-bonus-per-deal index
on `deal_referrer_bonuses`, one referrer field in the facts card, one bonus block in the bonus
card. "Manual amount" needs nothing new, that input is already editable before a bonus is
created.

Recommended fix: a `deal_referrers` join table, the referrer field and bonus card turned into a
repeatable list matching the buyer/seller split table's existing pattern, the per-deal unique
index moved to per-referrer. Estimated at roughly half a day. Full breakdown in
`.dev/client/plans/features/deal-referrers.md`. This is a time estimate only; no documented
billing rate for Fabian's own dev-services pricing exists anywhere in `.dev/client/` to turn it
into a € figure, that conversion is Fabian's own call.

Not built. Waiting on Fabian to take this number back to the client.

## 2026-12-02, catch-all category 6300, the list-view filter built and verified

Closes the one gap left open from 1 December's catch-all work. Added a toggle next to the
existing Archive toggle on the incoming-invoices list, narrowing to exactly the documents where
`cost_category_source = 'catchall'` -- no schema change needed, the column and value already
existed. Built on `dev` first (commit `9a10613`), merged into `van-oepen` clean.

Verified live, not just typechecked: ran this worktree's own dev server against the local-only
`van_oepen` Supabase stack (port 57321), never the client's live project. With two fixture
documents, neither tagged catch-all, the toggle correctly showed zero results. Tagged one
fixture row `cost_category_source = 'catchall'` directly in the local database; the toggle
immediately narrowed to exactly that row. Reverted the fixture afterward, confirmed by a
follow-up query. All three pieces of the original ask (manual correction, visible flag, finding
them without opening each one) are now done. Moved to `.dev/client/OPEN-ITEMS-ARCHIVE.md`.

## 2026-12-03, GetMyInvoices portal source wired into the Hub, real documents imported, two
## pipeline bugs found and fixed

Built on `dev` first (commit `010edf7`), merged into `van-oepen` clean: a `portal`-kind document
source card in the incoming-invoices document-sources screen, the real GetMyInvoices logo,
`ChannelKind` extended to include `"portal"`, and the sidebar label renamed from "Mailbox" to
"Document sources" (`nav.documentSources`). Verified live on `vanoepen.vercel.app`.

In `book-keeping` (not this repo): fixed a GetMyInvoices "Invalid user agent" rejection by adding
the required `GETMYINVOICES_ACCOUNT_ID` credential and sending it in the `User-Agent` header
(`src/adapters/inbound/getmyinvoices/client.py`, `channel.py`, both admin-ui and the real
adapter). Then ran the real pipeline (`bookkeeping run --tenant vanopen --channel getmyinvoices`)
end to end: all 35 real documents imported (0 remaining), visible live in incoming-invoices.

Checking why most of them showed "no company", two separate book-keeping bugs turned up, both
fixed on `book-keeping`'s `dev` and pushed (commits `c53c22c`, `26d3b64`, `faf5398`), full suite
green each time (4,319 tests):

1. `entity_aliases`-based company/property name matching was silently dead for every tenant on
   the renamed English schema (`documents`/`receipt_documents`/`procurement`): the resolver's own
   SQL still asked for `entity_type = 'gesellschaft'`/`'objekt'`, but the live constraint only
   allows `'company'`/`'property'`/`'category'`. Fixed by adding those two words to
   `schema_translation.py`'s `LEGACY_TO_ENGLISH` map, the same mechanism that already translates
   every other legacy table/column name for this schema family.
2. GetMyInvoices/Amazon marketplace receipts print their paid status as a bare word ("Bezahlt"),
   not a phrase like "bereits bezahlt" — the only shape the existing marker list recognized. Found
   that `Thresholds.paid_markers` has no tenant-config override path at all (it deliberately shares
   its name with an unrelated step, by design, confirmed by
   `TestAPerStepOverrideNeverReachesThePackThresholds`), so this had to be a global default change,
   not a per-tenant one: added the bare `"bezahlt"` marker and switched
   `paid_markers_ignore_negated` on by default so a real "noch nicht bezahlt" still correctly does
   not match.

Reprocessed all 35 real documents against both fixes (`bookkeeping reprocess --tenant vanopen
--ids ...`), verified against the live database, not assumed:
- Company resolved to `IVO · Immobilien van Oepen GbR` on 22 of 35. The other 13 are genuinely
  addressed to "Lea van Oepen" or "Robin van Oepen" personally (Amazon/Canva/pharmacy purchases),
  not the company — still needs a decision on whether those count as company expenses.
- The spurious "no IBAN, but this invoice must be paid by transfer" review flag cleared on 24 of
  35, everywhere the document's own OCR text actually says "Bezahlt". The remaining 11 (7 Canva
  subscription invoices, one Altruan credit note, K+K Hygiene's own invoice, one personally-named
  document, one with no payment wording of any kind) genuinely have no payment-status wording on
  them at all — correctly left for manual "Fix →" review, not a bug.

## 2026-12-03, Fabian's go-live priority list read in full, filing (section D) investigated and blocked

Read his 3 Dec message (section K) in full for the first time, not just the OPEN-ITEMS summary --
it gives an explicit, ordered priority list for everything before go-live, which now supersedes
the file-naming item as the actual top priority: filing end to end, the referral-date field, the
referrer-turnover question, wiring the three CRM fields to payout, the
`referrer_reduces_broker_basis` worked example, the Lexware category mapping, the open-items
screen check, and the `notary_amount` rename, in that order. Also read both attached chart-of-
accounts PDFs in full and confirmed directly against the real data: account 6770
"Verkaufsprovisionen" genuinely does not exist in van Oepen's live Lexware chart (the 67xx range
is exactly 6700/6710/6760), confirming Fabian's own finding.

Investigated item 1, filing (section D), without writing any code yet. Found three genuinely
separate filing mechanisms in book-keeping that look related but aren't: `inbox_renamer.py`
(renames in the source drive), `EntityFolderRouter`/`drive_folder_id` (routes a move within the
source drive into an entity subfolder), and `publishing.py`/`filing_targets.py`/`filing_binding`
(writes a separate copy to an external destination -- this is the one Fabian means). The
year/month folder-building logic for that third mechanism already exists
(`channel_root_by_year_and_month`), and book-keeping's admin-ui already has a complete, working
"file a copy into Microsoft 365" flow with its own filing-only credentials.

Tested it live in that admin-ui (tenants/vanopen/sources/email_imap): the stored credentials are
valid -- Microsoft accepts the app -- but the only folder reachable is "Attachments" inside
buchhaltung@immobilien-vanoepen.de's own personal OneDrive. No SharePoint site is listed at all.
This is exactly the one condition Fabian said to stop and wait on, not work around: the real
folder needs to move into a SharePoint team library and the app needs to be granted access to it,
both his/Robin's to arrange. Did not save any change in the admin-ui; left the source exactly as
found (filing still off). Full detail and the exact file/function references in
`.dev/client/OPEN-ITEMS.md`'s "build the filing end to end" and "run the SharePoint site listing"
entries.

Not yet built, waiting on that: the 4th folder level (the direction branch, on top of the
existing year/month logic) and the direction-from-document-type logic (nothing derives this
today; the AI's own `richtung` field is unreliable, confirmed by catching it misfiring on 5 real
documents during this same session, fixed by re-reading those 5 documents, not reported to the
client).
