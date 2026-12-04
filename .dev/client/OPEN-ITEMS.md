# Open Items

One entry per feature ask or question found in a client message. Status is one of: new, planned,
answered, done, deferred. Once an item is answered or done, move it to OPEN-ITEMS-ARCHIVE.md.
`deferred` stays here, it is not resolved, just deliberately not being worked on yet, with why
and what would make it relevant again, so it does not get mistaken for something still awaiting
an answer.

Entry shape:

## YYYY-MM-DD, ASK, short title
Source: conversation/<file>
Status: new

## YYYY-MM-DD, QUESTION, short title
Source: conversation/<file>
Status: open

## YYYY-MM-DD, ASK, short title
Source: conversation/<file>
Status: deferred
Why deferred: <the reason, and what would make it relevant again>

---

## 2026-12-03, QUESTION, rename already-stored documents to the corrected filename convention
Found while fixing "file naming in bookkeeping" (now archived, done): the pipeline config fix
only applies to documents stored from now on. Nothing in book-keeping renames an already-stored
Supabase Storage object after the fact. Retroactively renaming everything already there would be
new code, and needs Fabian's decision first: is it wanted at all, and what happens to anything
that already references the old storage path (a link already sent, a copy already pushed to
Lexware). Not built, not assumed either way.
Source: book-keeping/.dev/plans/features/vanopen-filename-convention-sync.md
Status: open

---

Entries below migrated 2026-11-30 from this worktree's own `planning/communication/sessions/`
log, archived in full at `.dev/client/history/sessions/`.

## 2026-10-15, QUESTION, BANKSapi/Pleo credentials and the bank-connections permission
Superseded, not actually open: the 2026-11-12 decision switched the bank/DATEV screens off
entirely and pulled `bank.read`/`bank.write`/`payments.write` from every role, per Fabian's
explicit ordering -- Lexware owns "paid" status for this client now. No bank or Pleo connection
is used, so there is nothing to configure. Wrongly carried forward as still-open in a later
session; corrected 30 Nov 2026 after being challenged on it.
Source: .dev/client/history/sessions/2026-10/2026-10-15-supabase-link-and-error-handling.md,
.dev/client/DECISIONS.md's "2026-11-12, bank and DATEV screens switched off" entry
Status: done

## 2026-10-15, QUESTION, referrer payout timing
Pay the referrer immediately, or only once the customer's own commission is received. Answered:
Fabian's 30 Nov message gives the three triggers side by side -- referrer payment fires at
invoicing, internal share at commission payment received, handover bonus at both invoices paid.
Matches the live `referrer_payout_timing = invoiced` setting, see the 2026-11-11 entry below.
Source: .dev/client/history/sessions/2026-10/2026-10-15-supabase-link-and-error-handling.md,
.dev/client/conversation/2026-11-30-1653-client.md
Status: done

## 2026-11-11, QUESTION, due-date gate policy
Still needs a decision. Raised alongside the referrer-settings rebuild and the permission
pull-back.
Source: .dev/client/history/sessions/2026-11/2026-11-11-briefing-review-and-cleanup.md
Status: open

## 2026-11-12, ASK, test outgoing/commission invoice push edge cases live
406 rejection cases, the rate limit, the attachment-size limit, and a brand-new vendor contact
are still untested against the real Lexware account. A retry after a partial push failure can
still create a duplicate voucher.
Source: .dev/client/history/sessions/2026-11/2026-11-12-lexware-live-testing-and-bank-switchoff.md
Status: open

## 2026-11-16, ASK, clean up four real test Lexware invoices
Corrected, checked directly in Lexware (not just the Hub's DB), 30 Nov 2026: there are 18, not
four. The Hub's own database shows nothing because the Hub-side rows were already deleted at some
point -- but Lexware itself keeps every voucher it was ever given, voided or not, so they are
still there and still visible to Ayla:
- 15 voided ("storniert"), RE202611-0174 through -0188, dated 13-17 Nov 2026, combined well over
  €100,000 in cancelled commission amounts (mostly €14,845.25 repeated, "TEST Buyer"/"TEST
  Seller", plus one €8,913/€8,925 pair and one €1.19). These cannot be deleted, only voided, and
  already are -- nothing further to do on these without Lexware's own support.
- 3 drafts ("Entwurf"), RE202611-0196/0197/0198, dated 26 Nov 2026, €1,190.00 each, "TEST Seller -
  Provision". Deleted directly in Lexware, 30 Nov 2026 (confirmed by explicit instruction); the
  "Entwürfe" count dropped from 3 to 0 and the three voucher numbers no longer appear.
The 15 voided ones are the only remainder and cannot be removed any further -- Lexware only
allows voiding, not deleting, once a voucher is finalised. Nothing left to do here without
Lexware's own support, if even that's possible.
Source: .dev/client/history/sessions/2026-11/2026-11-16-payment-due-date-testing-and-lexware-dunning-fix.md
Status: done

## 2026-11-27, QUESTION, is referrer_contact just a relabelled partner relationship
Confirmed live, 30 Nov 2026: yes. It is a `partner`-type relationship ("Verknüpfte Kontakte") whose
free-text `name` is "Tippgeber", same convention "Käufer" already uses for buyer relationships.
Confirmed the UI is not single-slot either (clicked "+" live, a second row appeared) -- two
referrers (Memelstraße 19's real case) already works without any PropStack-side change. Built and
deployed: `properties.referrer_contact_external_id`, synced via the existing `propstack-sync`
pipeline, read from `unit.relationships` not a custom field. Verified against all 849 live
properties, zero errors, correctly `null` everywhere (nobody has entered one yet). Resolving the
external id into a Hub `customers` row, and wiring it into actual bonus payout, is intentionally
not built yet -- see `.dev/client/plans/features/propstack-seven-fields.md`, which recommends that as a
later, separate slice.
Source: .dev/client/history/sessions/2026-11/2026-11-27-fabian-26nov-reply-and-reporting-leak.md,
.dev/client/plans/features/propstack-seven-fields.md
Status: done

## 2026-11-27, QUESTION, should bonuses.suggest_referrer be switched off
Answered, 30 Nov 2026: not deliberate. Checked `feature_settings`' own audit columns directly --
`bonuses.suggest_referrer` was switched on 20 Nov 2026 10:34:27 UTC by this session's own account,
for that day's live bonus test; `bonuses.suggest` was switched back off the same day at 14:57:38
as that test's cleanup, but `bonuses.suggest_referrer` was never reverted alongside it. Switched
off now, confirmed live. Its own catalogue description already says "switch on only once the
client has confirmed the values," which still has not happened -- Lea's six decisions remain
open.
Source: .dev/client/history/sessions/2026-11/2026-11-27-fabian-26nov-reply-and-reporting-leak.md
Status: done

## 2026-11-27, QUESTION, where did Nicole Kemmerich's admin role come from
Her app_users row was created 2026-10-06 with role admin directly, no later role_changed entry.
No `user_created` audit row exists for her despite that logging existing in the codebase since
18 Sep 2026, and no matching entry in `auth.audit_log_entries` either, so her account was not
created through the Team screen's normal (audited) flow -- it was inserted directly into the
database. Points to initial Hub setup/onboarding, not a live grant made later through the app.
No code gap found: employees created through the Team screen today are logged correctly.
Source: .dev/client/history/sessions/2026-11/2026-11-27-fabian-26nov-reply-and-reporting-leak.md
Status: answered

## 2026-11-27, QUESTION, does van Oepen's book-keeping tenant run date_type_issuer naming
Resolved, 30 Nov 2026 -- the earlier note that this needed book-keeping's own admin-registry
database was wrong. Checked `book-keeping`'s own code directly
(`src/adapters/db/filename_settings.py`): the pipeline reads `public.filename_settings` straight
from the tenant's own Hub database, "so the pipeline reads that row rather than carrying a second
copy that would silently disagree" -- no separate registry lookup involved for this question.
`date_type_issuer` is a real, implemented naming module in book-keeping
(`src/composition/registry/naming.py`), registered alongside `code_and_amount`. Since van Oepen's
live `filename_settings.convention` is `code_and_amount` (the default, never changed), book-keeping
is definitively using `code_and_amount` for van Oepen, not `date_type_issuer`. No longer needs
asking Fabian -- answerable from code alone.
Source: .dev/client/history/sessions/2026-11/2026-11-27-fabian-26nov-reply-and-reporting-leak.md
Status: answered

## 2026-11-30, QUESTION, build the realised-price write-back now, and how to tell Fabian
Built, deployed, live and pushed 30 Nov 2026. The precedent check was skipped because the
codebase itself answered the only real question (no existing pattern to copy), confirmed live on
a real deal. Still needs telling Fabian plainly: today's 1 Dec PDF wrongly told him this still
needed building, corrected on disk but not yet resent, see STATUS.md's 1 Dec entry.
Source: .dev/client/history/sessions/2026-11/2026-11-30-no-precedent-for-realised-price-writeback.md,
.dev/client/conversation/2026-11-30-1653-client.md
Status: answered

## 2026-11-30, ASK, build the seven PropStack fields
`referrer_contact` built, tested both match paths, deployed and live (30 Nov). The other four
(`referrer_tier`, `commission_share_user`, `commission_share_model`, `handover_bonus_user`) sync
correctly (a real sync bug found and fixed along the way) but are not wired into who actually
gets paid. Update, 1 Dec: the client answered five of the six open sub-questions today (only the
two-referrer case, Q3, is still open, cost only). Still genuinely blocked on the other half:
checked live 1 Dec, all four fields are still null on every property, nobody has created the
PropStack field definitions yet. Nobody has actually said whose job that is, Fabian never named
a person for it; an earlier session assumed it was the same person checked for the Living Immo
question, which was never said either. See
`.dev/client/plans/features/propstack-seven-fields.md` for what is buildable now versus what
still waits on the field definitions existing.
Source: .dev/client/conversation/2026-11-30-1653-client.md,
.dev/client/conversation/2026-12-01-1205-client.md
Status: new

## 2026-11-30, ASK, register the Lexware payment/cancellation webhook
Already done. Checked the live Lexware account directly (`GET /v1/event-subscriptions`, via a
temporary read-only Edge Function, deployed/invoked/deleted): all three subscriptions
(`payment.changed`, `voucher.changed`, `voucher.deleted`) are active, created 25 Nov 2026,
pointing at the correct `lexoffice-webhook` callback URL -- registered outside this codebase
(nothing here calls `POST /v1/event-subscriptions`), which is why the earlier note above said it
was still missing. A generic, idempotent `lexoffice-webhook-register` Edge Function was still
built and deployed for the next client, see DECISIONS.md. Paid status already arrives live, not
only on the 15-minute poll.
Source: .dev/client/conversation/2026-11-30-1653-client.md
Status: done

## 2026-11-30, ASK, re-run the historical referrer import from the real spreadsheet
Mostly already done, one row genuinely missing. The tier-counter exclusion (`is_legacy_payout`)
is already built and correct (`supabase/schema/0032_referrer_bonuses.sql`). Checked the real
`2026_09_Ausgangsrechnungen_Tippgeber.xlsx` (the copy the user downloaded from Drive themselves,
not a stale local copy) row by row against `deal_referrer_bonuses`: 12 of the 13 Tippgeber-sheet
rows are imported correctly, matching amounts and referrer names exactly. Row `2026-03` (Lukas
Schneider, 10% of EUR19,900 = EUR1,990, "Bungalow Im Tichelbruch 12 in Isselburg") was never
imported -- the existing import migration
(`20261125150000_historical_referrer_bonuses_import.sql`) simply never covered it. Cannot import
it without more: unlike the other 12, this transaction has no matching row anywhere in the
sheet's `Rechnungen_Auftragsabschlüsse` tab, so there is no buyer/seller/price/notary date to
build the required `deals` row from (`deal_referrer_bonuses.deal_id` is `not null`). Needs Fabian
to supply the underlying deal details for that one sale.
Source: .dev/client/conversation/2026-11-30-1653-client.md
Status: open

## 2026-11-30, ASK, build the three invoice mail-text templates from the attached file
Already done, confirmed live 30 Nov 2026 -- this was wrongly carried as still-blocked. All three
`invoice_mail_templates` rows exist with the exact subjects from the spec (Buyer; Seller under
threshold; Seller at/above threshold with the donation line), `donation_settings.threshold_amount
= 500000.00`. Fabian's own second message independently confirmed this too ("the three templates
are in place with the correct subjects and conditions"), built in an earlier part of this session
(task #62) from the real attachment, not retyped.
Source: .dev/client/conversation/2026-11-30-1653-client.md
Status: done

## 2026-11-30, ASK, update book-keeping's own file-naming module
Checked directly in the book-keeping repo's own code, 30 Nov 2026: this is already done, not
outstanding. `src/adapters/storage/naming/by_code_and_amount.py` is a complete, tested
implementation (separators, VAT suffix, description cutting, cost centre, umlaut
transliteration), registered in `src/composition/registry/naming.py` alongside the other three
conventions. It reads its settings live from `public.filename_settings` on the Hub's own
database (`src/adapters/db/filename_settings.py`), no separate registry needed. Van Oepen's live
value is `code_and_amount`, the default, confirmed unchanged. Fabian still believes this is "the
last technical item before go-live" -- it is not, and he should be told so directly.
Source: .dev/client/conversation/2026-11-30-1653-client.md
Status: done

## 2026-11-30, ASK, confirm Ayla's hidden fields are exactly margin + commission income
Confirmed live: `deals.commission_read` (the one gate) hides exactly the per-deal commission
column on the deal list, the draft-invoice amounts and commission overview card on the deal
detail page, and the matching figures on the agent reporting tabs -- nothing broader. Checked
the live grant table: `bookkeeper` does not have it, no personal override exists on Ayla's user
row either. Matches "hide the margin of a single sale and the agency's commission income, leave
the rest" exactly -- purchase price itself stays visible, only commission figures are gated.
Source: .dev/client/conversation/2026-11-30-1653-client.md
Status: done

## 2026-11-30, ASK, confirm the outgoing-invoice two-stage accounting check is built and switchable
Confirmed live: `invoice_settings.require_accounting_check` (default false, switchable) holds the
auto-push-to-Lexware trigger until `outgoing_invoices.accounting_checked_at` is set by a human,
then a second trigger fires the push. Matches "a check by accounting between creation and
Lexware... switched off later" exactly. Live value is `true`, matching Fabian's own confirmation
that it's on.
Source: .dev/client/conversation/2026-11-30-1653-client.md
Status: done

## 2026-11-30, QUESTION, payment terms on buyer invoices (3.3)
Answered, not a bug: `create_deal_invoices()` already splits this correctly -- buyer due date is
`invoice_date + invoice_settings.buyer_payment_term_days` (live value 7), seller due date is the
property's own `payment_due_date`. Checked for buyer invoices with a due date not matching this
rule, so Fabian could correct them: zero buyer-side outgoing invoices exist in the Hub at all, so
there is nothing to correct there. If he means invoices created directly in Lexware outside the
Hub, that's outside what this database can show.
Source: .dev/client/conversation/2026-11-30-1653-client.md
Status: done

## 2026-11-30, QUESTION, is the open-items screen switched off
Answered: yes, `page.open_items` and `page.open_item_whitelist` are both `enabled: false` live.
Source: .dev/client/conversation/2026-11-30-1653-client.md
Status: done

## 2026-11-30, QUESTION, roles -- Ayla Bookkeeper, Robin Administrator
Answered: both already correct live. Ayla (`buchhaltung@immobilien-vanoepen.de`) has role
`bookkeeper`, Robin (`robin.vanoepen@immobilien-vanoepen.de`) has role `admin`. No change needed.
Source: .dev/client/conversation/2026-11-30-1653-client.md
Status: done

## 2026-11-30, ASK, confirm the €1,000 second-approval threshold is actually set live
Confirmed live: one `approval_rules` row, `min_amount = 1000.00`, `skip_step_2 = false`, step 1
Ayla Senel, step 2 Robin Van Oepen. Matches "either one of them, not both... €1,000 gross, above
which the document additionally goes to management" exactly.
Source: .dev/client/conversation/2026-11-30-1653-client.md
Status: done

## 2026-12-01, ASK, cost the tier-year anchor change (referral date, not notary date)
Client's answer reverses the 17 Nov agreement: a referral's calendar year is decided by the
referral date (Datum der Empfehlung), not the notary date. Checked the live code first, not
assumed: `referrer_bonus_tier(p_referrer_customer_id, p_earned_on)` already takes a year-anchor
date, but `earned_on` is forced to the deal's `notarised_on` by a trigger
(`0073_referrer_bonus_earned_on_from_the_deal.sql`) -- there is no "referral date" field
anywhere, Hub or PropStack, to switch it to. This is new work, not a setting to flip. Do not
build -- cost it. Fabian's three questions to answer: can PropStack hold a new date custom field
for this; what happens to the 13 already-imported historical referrals with no referral date on
record (his proposal: fall back to notary date for imports, referral date only from January --
flag if this is a problem); does the tier counter need both dates stored, or the referral date
alone.
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: new

## 2026-12-01, ASK, build referrer_reduces_broker_basis end to end
Built, unit-tested (3 new cases in `bonuses.test.ts`, all 14 passing), typechecked, linted, and
pushed, 1 Dec 2026. `suggestBonuses()` now deducts the deal's referrer bonus before either the
10% or 50% share when the setting is on. The setting itself stays `false` live, nothing changes
for anyone yet.

Verified end-to-end on a local, throwaway test database, 2 Dec 2026: a synthetic deal (€300,000
purchase price, 3% seller fee, €9,000 net commission, €1,500 fixed office fee, 50% own-job share,
a €2,000 referrer bonus fixture) produces the correct deduction once the "take the referrer fee
off first" setting is switched on in that local Bonus rules panel -- breakdown shows Net
commission €9,000.00, Referrer fee -€2,000.00, Costs -€0.00, Fixed office fee -€1,500.00, Share
50%, Your bonus €2,750.00, matching (9000-2000-1500)*50%=2750 exactly. This confirms the
calculation logic is correct, but it is not the real-deal example Fabian asked for -- it used
fixture data on a local database the client has never touched, nothing in the live van Oepen
database or in Lexware. The actual limitation stands as it did on 1 Dec: checked all 12 real
referrer deals directly, none has a scenario where the percentage share actually applies (no
broker assigned, or the same person on both sides of the lead). Still owed once a real deal
exercises both conditions at once, or a decision from Fabian that the synthetic verification is
enough to go live without one. Full detail: `.dev/client/plans/features/referrer-reduces-broker-basis.md`.
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: deferred, the calculation is built and verified against synthetic data, but the real-deal
worked example Fabian asked for is still not possible until a real deal has both an active
referral and a percentage-based share at once

## 2026-12-01, ASK, build referrer_tier resolution: Hub default, PropStack override when filled
Confirmed by the client: when `referrer_tier` (PropStack) is empty, the Hub calculates and
pre-fills the tier. When a human has set it by hand in PropStack, that value wins over the
Hub's own calculation. Reason given: individual side-agreements. Build as stated -- this is a
confirmation, not an open question.

Built and verified end-to-end, 2 Dec 2026, on the local throwaway test database (same one used
for the referrer-reduces-broker-basis check above). `deal-referrer-bonus-card.tsx` now reads
`properties.referrer_tier_from_crm` (synced from PropStack's own field, added to `DEAL_SELECT` in
`src/data/deals/deals.ts`) and uses it in place of the Hub's own `referrer_bonus_tier()` result
whenever it is not null. When the two differ, the UI shows the Hub's own calculation struck
through underneath the PropStack value in use, so nothing is silently overridden -- verified with
a local fixture (`referrer_tier_from_crm = 4` on a test property, Hub would have calculated tier
1): "PropStack sets this referral's number by hand: 4 this year, €2,000.00" with "The Hub would
otherwise calculate: ~~This would be their referral number 1 this year: €1,000.00~~" struck
through beneath it.

**The same limitation as the referrer-reduces-broker-basis item**: this is proven against a
fixture value on a disposable local database, not real PropStack data. `referrer_tier_from_crm`
is still `null` on every real property, because nobody has created the PropStack field
definitions yet (see the "build the seven PropStack fields" entry below -- same root blocker).
Lint and typecheck both clean for the changed files.
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: done, verified against synthetic data only -- still blocked on the PropStack field
definitions existing before it can be exercised with real data

## 2026-12-01, ASK, confirm internal share / handover bonus payout to different people
Client's example: one person brings the lead (gets the 10%/50% share), a different person
markets the property and later gets the handover bonus. The two fields (`commission_share_user`,
`handover_bonus_user`) already allow this at the field level -- Fabian wants it confirmed that
this holds all the way through to the actual payout, not just that the fields can be set
differently. He explicitly did not ask for two people to split one internal share on the same
deal -- keep that as one field.

Checked first, 2 Dec 2026: two separate mechanisms exist, and only one of them worked before
today. `deal.acquired_by`/`deal.handled_by` already produced exactly the client's outcome (lead
owner gets the share, handler gets the handover bonus, to two different people) whenever a deal
is not "own lead" and the two fields differ -- that part needed no new work. But
`commission_share_user_external_id`/`handover_bonus_user_external_id`, the two PropStack-synced
fields Fabian actually named, were not wired into `suggestBonuses()` at all -- same "synced but
unused" gap as `referrer_tier` was before the item above. This matches what the 1 Dec PDF reply
already told Fabian (point 6: "the same wiring as point 3, not yet built").

Built and verified same as point 3, 2 Dec 2026: `bonuses.ts`'s `BonusDealFacts` gained
`commissionShareUserId`/`handoverBonusUserId`, resolved in `bonus-suggestions-card.tsx` from the
property's PropStack external ids via `app_users.crm_external_id` (the same match pattern already
used by `0049_agent_commission_report.sql`). When set, they now override who the own-lead share,
company-lead share, and handover (notary) bonus go to; 4 new unit tests added
(`bonuses.test.ts`, 18/18 passing), lint/typecheck both clean. Verified live on the local
throwaway database: setting `commission_share_user_external_id` on a test property correctly
redirected the "Share (own job)" suggestion from one fixture employee to another.

**Same limitation as the referrer_tier item above**: proven against fixture data on the
disposable local database only. Both PropStack fields are still null on every real property, same
root blocker (nobody has created the PropStack field definitions yet).
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: done, verified against synthetic data only -- still blocked on the PropStack field
definitions existing before it can be exercised with real data

## 2026-12-01, ASK, cost two referrers on one property with manual amounts
Client: rare case, no fixed splitting rule wanted -- they want to set each referrer's amount by
hand when it happens. Cost it, don't build on spec; Fabian decides with the client once he has a
number.
Costed, not built: PropStack side already supports a second referrer contact today, no CRM change
needed. The Hub side is single all the way down (one column on `deals`, one unique-bonus
constraint, one-field UI); "manual amount" is already free, the input is already editable before
a bonus is created. Recommended fix is a `deal_referrers` join table plus turning the single
referrer field/card into a repeatable list, same pattern the buyer/seller split table already
uses, roughly half a day. See `.dev/client/plans/features/deal-referrers.md` for the full
breakdown. This is a time estimate only, no documented billing rate for Fabian's dev work exists
in these files to convert it to a € figure.
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: costed, waiting on Fabian/client decision

## 2026-12-01, ASK, read the tax rate from the document, never derive it from the category
Client's bookkeeper corrects Fabian's 25 Nov guidance (the "treat 19% as default" note is now
superseded): the tax rate depends on the supplier/service, not the category or account -- the
same account can carry 19% or 7% (her example: Bewirtung). Read the rate off the document itself;
when Lexware rejects the combination, surface the rejection rather than guessing a rate.
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: new

## 2026-12-03, ASK, build the filing end to end (SharePoint folder structure)
Fabian (section D), the top priority on his own ordered list (section K #1): root folder
`Immobilien van Oepen_ADMIN_BUCHHALTUNG`, two branches by document direction
(`01_RECHNUNGEN_EINNAHMEN`/`02_RECHNUNGEN_AUSGABEN`), year then `MM_YYYY` month folders below
each, missing folders created automatically. Filing date is the document date, never the payment
or processing date. Direction derived from the document type, never from who created it (the
referrer credit note is the one exception: incoming despite the Hub creating it).

Investigated 2026-12-03: the year/month folder-building mechanism already exists in book-keeping
(`channel_root_by_year_and_month` in `adapters/outbound/filing_targets.py`), already matches the
`MM_YYYY` shape, and the admin-ui already has a complete "file a copy into Microsoft 365" flow
with its own filing-only credentials, tested live and working. What's missing: a 4th folder level
for the direction branch (today's mechanism only does root -> year -> month), the
direction-from-document-type logic (nothing derives this today; the AI's own `richtung` field is
unreliable -- caught it misfiring on 5 real documents during this same session), and the actual
SharePoint site/folder, which is blocked -- see the "run the SharePoint site listing" entry below,
confirmed today as reaching only a personal OneDrive, no site.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: open, blocked on the SharePoint site/grant below

## 2026-12-01, ASK, run the SharePoint site listing once Microsoft credentials land
Robin created the app registration; the three credential values are coming via 1Password (not
Slack). Fabian's follow-up removes the earlier "folder path" blocker: no path is needed from
Robin at all -- `listSharePointSites()`/`listSharePointFolders()`
(`src/lib/graph/drive-folders.server.ts`) list folders by id, not a typed path. Once the
credentials are in the vault, run the site listing and send Fabian the result; Robin picks from
that list. Two things to watch, per Fabian: the picker skips personal OneDrive
(`site.webUrl?.includes("/personal/")`), so if the client actually means Robin's personal
OneDrive rather than a SharePoint site, the list comes back empty and needs a conversation, not a
fix; and the app is registered `Sites.Selected`, so an empty or very short list may mean sites
haven't been granted to the app yet, not a bug.

Run 2026-12-03, live in book-keeping's own admin-ui (tenants/vanopen/sources/email_imap, not the
Hub's own unrelated/legacy folder picker -- that one is hardcoded to Dropbox and not the real
mechanism). Credentials are valid: "Microsoft accepted the app." But the only folder reachable is
"Attachments" inside buchhaltung@immobilien-vanoepen.de's own PERSONAL OneDrive -- no SharePoint
site is listed at all. Both of Fabian's flagged risks are real at once: it's a personal OneDrive,
and no site has been granted to the app yet either way. Per his own instruction, this is the one
case to stop and wait on, not work around: the folder needs to move into a real SharePoint team
library, and the app needs to be granted access to it, both on his/Robin's side.
Source: .dev/client/conversation/2026-12-01-1209-client.md,
.dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: open, waiting on Fabian/Robin to move the folder into a SharePoint site and grant access

## 2026-12-01, QUESTION, name the due-date case Fabian should decide
Fabian: "You wrote that there is still no decision. From my side, E1 is decided, and
invoice_settings.buyer_payment_term_days is set to 7 in the live database: Buyers: Seven days.
Sellers: The purchase-price due date. So I think you mean a different case. Is it what should
happen when the purchase-price due date is set to 'no fixed date'? Name the case, and I'll decide
it today."
This is on me to answer, not Fabian -- he is waiting for the exact case named before he can
decide it.
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: new

## 2026-12-01, ASK, Lukas Schneider, about €2,000 referral
Fabian: "I am asking the client for the buyer, seller, price and date of that sale. You'll get it
as soon as it comes back."
Blocked on the client; nothing to chase on this side until Fabian sends the deal details.
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: new, blocked on client

## 2026-11-26/2026-12-01, ASK, list of buyer invoices created with the wrong due date
Fabian, 26 Nov: "Buyer invoices with incorrect due dates: The list of buyer invoices created with
the wrong due date. You said you would make one. Given there are only two invoices in total, this
should be quick." Still listed as open in Fabian's 1 Dec message (section G).
Source: .dev/client/conversation/2026-11-26-client/files/message-fabian-to-faheem-26nov2026.md,
.dev/client/conversation/2026-12-01-1205-client.md
Status: new

## 2026-11-26/2026-12-01, ASK, invoice RE202611-0188 has no due date at all
Fabian, 26 Nov: "There are two outgoing invoices in production, both from 17 November: One has a
seven-day term. The other has no due_date at all -- it is NULL... However, an invoice going out
with no due date is a separate fault nobody reported. Please look at how that one got created."
The 1 Dec message names it directly: RE202611-0188.
Source: .dev/client/conversation/2026-11-26-client/files/message-fabian-to-faheem-26nov2026.md,
.dev/client/conversation/2026-12-01-1205-client.md
Status: new

## 2026-11-26/2026-12-01, ASK, payment_term_label_buyer / payment_term_label_seller both empty
Fabian, 26 Nov: "payment_term_label_buyer [and] payment_term_label_seller [are both empty]. The
seller's term is not a number of days; it is a condition -- 'bei Eingang der
Kaufpreiszahlung'. If that wording is not printed on the invoice, the recipient sees a date with
no explanation. Please fill both labels."
Source: .dev/client/conversation/2026-11-26-client/files/message-fabian-to-faheem-26nov2026.md,
.dev/client/conversation/2026-12-01-1205-client.md
Status: new

## 2026-11-26/2026-12-01, QUESTION, credit notes -- the "due" and "paid out" states
Fabian, 26 Nov: "Credit notes: The two separate states, 'due' and 'paid out', with the wait for
bank details in between." His 1 Dec message: "I am speaking to their tax adviser at 15:00 today.
You'll get the form, the number range and the account for the credit notes straight afterwards --
that unblocks the last piece." Credit notes stay manual until that call resolves the form/number
range/account; check whether Fabian has since sent that follow-up.
Source: .dev/client/conversation/2026-11-26-client/files/message-fabian-to-faheem-26nov2026.md,
.dev/client/conversation/2026-12-01-1205-client.md
Status: new, was blocked on the 1 Dec 15:00 tax-adviser call -- check for a follow-up message

## 2026-11-26/2026-12-01, ASK, historical import matched by property address
Fabian, 26 Nov: "Historical import: Matching the nine existing deals to the spreadsheet rows by
property address." The 23 Nov message already recommended hand-checking over an automatic match
("Nine rows is few enough that a person checking them beats an automatic match on price and
notary date, which goes wrong the first time two properties share a street.").
Source: .dev/client/conversation/2026-11-26-client/files/message-fabian-to-faheem-26nov2026.md,
.dev/client/conversation/2026-12-01-1205-client.md,
.dev/client/conversation/2026-11-23-client/files/message-fabian-to-faheem-23nov2026.md
Status: new

## 2026-11-26/2026-12-01, ASK, alignment with Nik on Living Immo
Fabian, 26 Nov: "Alignment with Nik on Living Immo: This is my third time asking, and it bears on
the realised-price question above." Still listed open in the 1 Dec message (section G). Separate
from, and not resolved by, the code-only precedent check already done 30 November (own entry
above, "realised price back to PropStack, the precedent question is resolved") -- that answered
whether Living Immo's own code has a writeback pattern to copy (it does not), not whether the
actual conversation with Nik has happened.
Source: .dev/client/conversation/2026-11-26-client/files/message-fabian-to-faheem-26nov2026.md,
.dev/client/conversation/2026-12-01-1205-client.md
Status: new

## 2026-12-03, ASK, mandatory referrer-turnover question before every payout
Fabian, relaying the tax adviser (section F.2): the only genuinely new business logic from the
call. Before every referrer payout, someone at van Oepen must answer whether that referrer has
other business turnover (over EUR 25,000/year, or they waived the section 19 exemption). If yes,
a full compliant credit note is required: name and address of both parties, the referrer's own
tax number (not van Oepen's), issue date and a sequential number from the existing range,
quantity/type of service plus the service date, the amount broken down by tax rate, and the word
"Gutschrift" per section 14 (4) no. 10 UStG. If no, the existing simple document stays as it is.
Add this as a required field on the referrer, with the two document forms behind it -- the system
enforces the question, the client answers it.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: new

## 2026-12-03, ASK, rename bonus_settings.notary_amount
Fabian (section H.2): the column name still says notarisation while the bonus actually triggers
once both invoices are paid, not at notarisation. Nothing broken, but it will mislead the next
reader. Rename it in the template next time that area is touched -- a naming fix, not
client-specific, so it belongs on dev/main per this repo's own rule 4, not only on this branch.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: new


## 2026-12-03, ASK, load Lexware posting categories and fill category_account_mapping
Fabian (section M.3): `categories` holds 10 rows, 8 already carry a `lexware_category_id`; the two
without are the outgoing commission ones, COMMISSION_BUYER and COMMISSION_SELLER.
`category_account_mapping` is empty today, so nothing links a category to an account number yet.
The posting categories come from the Lexware API through the edge function that already exists --
`lexoffice-categories` calls `listPostingCategories` -- load them from there. The two attached
chart-of-accounts PDFs are for reading account numbers against categories, not the source of the
mapping itself. Do not assign account 6770 "Verkaufsprovisionen" until the tax adviser confirms
which category lands on it (section F.3) -- that one account stays blocked, the rest of the
mapping is not.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: new

## 2026-12-03, QUESTION, could KMAG's DATEV pull double-book anything the Hub sends
Fabian (section F.4): the tax adviser confirmed on the call that KMAG pulls data out of Lexware
actively through the DATEV interface, not by manual export as Ayla had assumed. Worth checking
whether anything the Hub sends to Lexware could arrive twice on his side as a result.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: open
