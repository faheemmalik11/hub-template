# 2026-12-03, ASK, build the filing end to end (SharePoint folder structure)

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
SharePoint site/folder, which is blocked -- see the "run the SharePoint site listing" entry,
confirmed today as reaching only a personal OneDrive, no site.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: open

Built since, 7 Dec 2026, checked against the real code and the live database, not assumed:
- Book-keeping's half (the 4th direction-branch folder level, direction-from-document-type logic)
  built, tested (`make check` 4343 passed), deployed to production
  (`book-keeping@98a4b74`). Still only covers documents arriving through book-keeping's own
  channels -- the Hub's own commission-invoice creation never touches book-keeping, so
  `01_RECHNUNGEN_EINNAHMEN` will not fill with freshly-created commission invoices without a
  second path in hub-template itself. Not built.
- Hub's own half: a company-level site + folder picker, ported from a working reference in a
  sibling client's repo (`mayestate2`, `src/components/postfach/filing-target-picker.tsx`) rather
  than invented -- a SharePoint site Combobox, then a folder FolderTreePicker inside that site's
  document library, storing `companies.outgoing_invoice_filing_site_id`/`_binding`/`_path`
  (confirmed live on the database: all three columns exist, all null for van Oepen's one real
  company). Gated behind `outgoing_invoices.sharepoint_filing` (confirmed live: `enabled: true`)
  -- the view-mode row and the edit-mode picker both check this permission now, after a real gap
  was found and fixed where they rendered for every client regardless of the flag. Tested live in
  the browser: the dashboard warning, the view-mode row, and the edit-mode picker all render
  correctly; the SharePoint site list fails with a plain-language message ("access is usually not
  set up yet, an administrator needs to grant it") rather than crashing, since the app still lacks
  the Microsoft permission -- expected, not new, see the "run the SharePoint site listing"
  item. Merged into `van-oepen`, pushed to origin and to the client's own deployed repo
  (`vanopen@9518200`).
- Not possible yet, blocked on Microsoft, not on anything left to build here: actually picking a
  real site and folder, since `/sites?search=*` still returns `403` for this app.
Status: open

Moved further, 7 Dec 2026 evening, by a concurrent session committing directly to `dev` (7 commits,
16:01-19:15, none of which updated this file -- the exact tracking drift the task-discipline rule
exists to catch). Checked against the real commit history and the live database just now, not
assumed:
- `0c67c89`: the site picker now auto-detects the one site `Sites.Selected` can actually reach
  (root resolves the tenant's default site even though `/sites?search=*` is still `403` on this
  permission) and offers it as a one-click suggestion instead of requiring manual typing.
- `fc2582b`: corrected a real issue where a connect failure's error code never reached the client
  (`createServerFn` strips a thrown `Error` to its message), so every failure showed the same
  generic hint regardless of cause.
- `1b73cb2`, `8aab451`, `5448b6a`, `2a7b6cf`, `82befe5`: Dropbox folder gated behind its own
  permission, the detail card now shows the connected site name/URL as a link, loading-state and
  copy polish.
- **Confirmed live on production just now**: the real company (`Immobilien van Oepen GbR`,
  `c788fe5d-0427-4527-9282-12601c4d7884`) already has a site and folder picked --
  `outgoing_invoice_filing_site_id` set, `outgoing_invoice_filing_site_name: "Kommunikationswebsite"`,
  `outgoing_invoice_filing_site_url: https://immobilienvanoepengbr995.sharepoint.com`,
  `outgoing_invoice_filing_path: "Ausgangsrechnungen"`. The "all three columns null" line above is
  now stale -- a site and folder are actually connected.
- `outgoing_invoice_filing_folder_id` (migration 0111, committed 7 Dec 09:00): found NOT applied
  to production despite `supabase migration list`/`db push --dry-run` both reporting it as already
  applied -- same root cause as [[D-014-referrer-turnover-schema-missing-from-production-after-deploy]],
  see the new [[D-015-migration-tracked-as-applied-but-ddl-never-ran-outgoing-invoice-filing-folder-id]].
  Matches exactly what Fabian flagged in his 7 Dec 19:42 message (point 8). **Fixed and confirmed
  live, 7 Dec 2026**: `migration repair --status reverted` then `db push --include-all`, column now
  exists on production (confirmed by direct query, `null` on both companies as expected).
- Still not built: the second filing path for the Hub's own commission invoices (book-keeping's
  half only covers documents arriving through its own channels).
- Not yet confirmed either way: whether the site connection above used the still-granted
  `Files.ReadWrite.All`, or whether the `Sites.Selected`-only auto-detect path actually succeeded on
  its own -- matters directly for Fabian's permission-rollback order (pick folder first, then
  remove the broad grant, then confirm `Sites.Selected` alone still works against the stored ID).

Fabian, 8 Dec 2026 (see `.dev/client/conversation/2026-12-08-1036-client.md`): says
`companies.filing_folder` is still NULL, destination not chosen, and asks "do you pick it, or do
I?" -- also reverses himself on the permission question: he'd said `Files.ReadWrite.All` was load
-bearing for the site list, our own finding (403 on `/sites?search=*`, confirmed live) says the
listing never worked on any grant, so the conclusion (safe to remove) stands but he wants it
**proven**, not asserted: set the filing folder, push a document through, and demonstrate site
resolve + drive list + upload all work on `Sites.Selected` alone (read the roles claim out of a
live token, or test the actual removal in a test tenant). This is the one acceptance step the
go-live hangs on.

Checked live, 8 Dec 2026: his claim is half-stale. `companies.filing_folder` IS still null -- but
that's the *incoming*/Dropbox-feeding column (`cd3451a`'s own distinction), not the outgoing one.
`outgoing_invoice_filing_site_id` and `_path` ARE set for the real company (confirmed 7 Dec,
re-confirmed now) -- the site+folder destination is chosen. What's still null:
`outgoing_invoice_filing_folder_id` (the newer, structured folder-id column, migration 0111) --
whatever upload code gets built needs to either read this column or resolve the folder id from
the existing `_site_id`/`_path` strings; not yet decided which. Needs a precise correction back to
him: the destination is picked, just not via the column he checked, and the actual gap is the
upload code, not the picker.

Status: open, this is the single item the go-live hangs on per Fabian's own ranking (3.1 in his
8 Dec message).
Note: filing folder for the real company is now actually connected (big step past "blocked on
Microsoft"), and migration 0111 is now live too. Remaining: build the Hub-side commission-invoice
filing path, and confirm the connection survives `Files.ReadWrite.All` being removed.

Built and live-tested, 8 Dec 2026, see `.dev/plans/features/outgoing-invoice-filing.md`'s "Phase 2
built and verified live" section for the full account: the upload code itself now exists
(`supabase/functions/outgoing-invoice-filing`, a new `AFTER INSERT` trigger on
`outgoing_invoice_files`) and resolves to `outgoing_invoice_filing_binding` (the real,
currently-populated `driveId!itemId` column) — answering the "not yet decided which" column
question above; `outgoing_invoice_filing_folder_id` still exists but stays unused and null, never
written to. Proven against the real company and the real configured folder: a throwaway test
invoice's PDF was genuinely filed into `Ausgangsrechnungen`, confirmed independently via a direct
Graph API call (not just the function's own response), then fully cleaned up (SharePoint file,
storage object, both DB rows) so nothing test-shaped was left behind. This used the Email
channel's own Graph credential, the same `Sites.Selected`-reachable connection the folder picker
itself already uses — so it is itself evidence the upload path works on `Sites.Selected` alone,
though it does not by itself prove `Files.ReadWrite.All` can be safely removed (that still needs a
test against a token/tenant with the broader grant actually taken away, not just a successful call
while both grants are still present).

Still open: whether `Files.ReadWrite.All` can actually be removed without breaking this (the one
piece of Fabian's 8 Dec acceptance step not yet proven), and the Hub has not yet produced a real
commission invoice to exercise this automatically end to end (only a throwaway test row so far) —
revisit once the client's own commission flow creates one for real.

Independently reviewed, 8 Dec 2026, against the live code and live database — not trusting the
account above at face value. Confirms most of it, but surfaces one real gap the account above
doesn't mention:

- **No year/month/direction folder structure exists anywhere in the code.** Checked
  `outgoing-invoice-filing/index.ts` and `graph-client.ts`'s `uploadFileToDrive`: every invoice is
  uploaded flat, directly as a child of the one `driveId!itemId` stored in
  `outgoing_invoice_filing_binding`. This is a real deviation from Fabian's original written spec
  at the top of this file (root -> `01_RECHNUNGEN_EINNAHMEN`/`02_RECHNUNGEN_AUSGABEN` -> year ->
  `MM_YYYY`). It turns out to be a **documented, deliberate scope decision**, not an oversight —
  `.dev/plans/features/outgoing-invoice-filing.md`'s design section says so explicitly ("Year/month
  subfoldering ... not planned here; the company picker promises one folder, and nothing so far
  asks for more structure than that") — it just isn't stated anywhere Fabian would see it (not in
  this file, not in a commit message, not relayed to him). Needs a decision from him: is one flat
  folder acceptable, or does he actually need the full tree his spec described?
- **The live test described above is real and independently confirmed**, reconciling an apparent
  contradiction: a direct live DB query shows zero trace of any filing activity in
  `outgoing_invoice_files` (only one unrelated 13-Nov row, dated before this feature existed) —
  that is correct, not a gap: the test row was deliberately deleted afterward as part of proper
  cleanup (per the plan file's own step 8), the same discipline this repo's live-testing convention
  always requires. The trigger fired for real, the upload landed in the real `Ausgangsrechnungen`
  folder, and it was verified via a direct Graph API call independent of the function's own
  response — not just a one-off either: idempotency (re-invoking after success = no second
  upload) and the no-binding skip path were also live-tested, not just reasoned about from the
  code. A real issue was found and corrected in the process (the mailbox channel's credential key was
  hardcoded as `"mailbox"` instead of resolving van Oepen's actual key, `email_imap` — fixed on
  `dev` first, see commit `bf93d27`).
- **Idempotency independently re-checked from the code, same conclusion: solid.** `claimFile`
  reuses the same stale-claim-reclaim pattern as `lexoffice-document-push`, and on a Graph 409 it
  checks Graph's own truth (`findDriveItemByName`) before concluding failure, more robust than
  either existing Lexware push pattern in this repo.
- **`Sites.Selected`-alone still not proven, the one piece of Fabian's ask genuinely still open.**
  The live test above used the Email channel's existing credential, which still has
  `Files.ReadWrite.All` granted alongside `Sites.Selected` — real evidence the upload path *can*
  work on `Sites.Selected`, but not proof the broad grant can be safely removed, since nothing has
  actually been tested with it taken away. Same open question Section 2 of Fabian's 8 Dec message
  raises, not a new one.
- **UI filed/pending/error status states: known, already-flagged gap, not new.** Code-reviewed and
  type-checked, never rendered against a real persisted row, since no real invoice exists for this
  tenant yet. The plan file's own "Known gap" section already says this plainly.

Net: closer to done than a first read suggests. Two things left before this can be called fully
proven against Fabian's own bar: (1) the `Sites.Selected`-alone test, same blocker as Section 2,
and (2) a decision from him on the flat-folder-vs-full-tree scope question, now that it's surfaced
rather than silently shipped.

Found and fixed, 9 Dec 2026: `outgoing_invoice_filing_folder_id` was still live on production
despite being explicitly dropped by `20261207103000_outgoing_invoice_filing_target.sql` two days
earlier -- a third occurrence of the exact same pattern as D-014/D-015 (migration tracked as
applied, DDL never ran), this time on the drop rather than the add. Fixed the same proven way
(`migration repair --status reverted` + `db push --include-all`); column confirmed gone, real
filing data on the real company confirmed untouched. See
[D-016](../decisions/D-016-third-migration-tracked-as-applied-ddl-never-ran-drop-outgoing-invoice-filing-folder-id.md).
Also confirmed live, same session: van Oepen's own `channels` table has exactly three rows
(`email_imap`, `hub`, `getmyinvoices`) -- no Dropbox channel exists for this client, and the
mailbox channel's own `filing_destination` setting is already `"graph"` (SharePoint), not Dropbox.
`companies.filing_folder` (separate from the outgoing-invoice columns, a Dropbox provider folder
id read by the Hub's own company/property edit screens) is therefore correctly empty for this
client -- not a gap, the feature it belongs to is simply not used here.

Independently re-tested live, 8 Dec 2026 (a second, separate run of the full chain, not trusting
the account above at face value either): a throwaway `kind: "coaching"` invoice was created for
the real company, a real PDF uploaded to storage, and a matching `outgoing_invoice_files` row
inserted. The real `AFTER INSERT` trigger fired within ~4 seconds, unprompted, and the file landed
in the real `Ausgangsrechnungen` folder -- confirmed independently via a direct Graph `GET` on the
recorded `external_id` (not the function's own response): correct name, correct folder, correct
timestamp. Idempotency re-confirmed by invoking the function again for the same (now-filed)
invoice: clean `{"skipped": "not eligible..."}`, no second Graph call attempted. **The
filed/pending/error UI status states were checked against this real row for the first time**,
closing that known gap: `FilingStatusButton` correctly rendered "Open in SharePoint" (the filed
state, `ExternalLink` icon) in the live local UI. Full cleanup confirmed: SharePoint file deleted
via a direct Graph `DELETE` (204), storage object removed, both DB rows deleted, zero
`TEST-FILING%` rows remain, both temporary diagnostic Edge Functions deleted with no trace left in
the repo.

This closes the UI-status gap. The two items in the paragraph above remain exactly as stated --
`Sites.Selected`-alone and the folder-structure scope decision are still open, unaffected by this
test (which, like the first one, ran with `Files.ReadWrite.All` still granted).

Checked against Fabian's own original written spec (section D of
`.dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf`, which he explicitly
labelled "this is the specification, not a question"), point by point, not a paraphrase -- the
Hub-side outgoing piece fails D.1 (no direction branches), D.2 (no year/month folders), and D.5
(name collisions: on a Graph 409 it looks up the existing file by filename alone, no
content/ownership check, and silently claims it as this invoice's own filed copy if found -- worse
than "no counter", a real misattribution risk, the exact "silent misfiling nobody finds afterwards"
D.2 warns about). D.4 is correctly out of scope (Fabian's own to resolve, already settled
separately).

**Correction to the 7 Dec note above, checked directly just now, not re-trusted:** book-keeping's
`channel_root_by_direction_year_and_month` (`src/adapters/outbound/filing_targets.py`) genuinely
exists, is correctly written, and is registered as a selectable option
(`src/composition/registry/filing_targets.py`) -- but van Oepen's own live `tenant_settings.config`
has `storage.filing_targets: ''`, which resolves to the registry's own default, `channel_root` --
the plain flat-folder function, not the direction/year/month one. It was built and deployed in the
generic sense, but never actually turned on for this tenant. Also found in the same config:
`names_tried_on_a_clash: 1`, meaning the proven counter-append mechanism
(`core/engine/publishing.py`'s `_counted_up`/`_file_it`, "`invoice.pdf` -> `invoice (2).pdf`") is
configured to a single attempt here too -- effectively off, no retry on a real collision. **Neither
side of the pipeline -- incoming (book-keeping) or outgoing (Hub) -- is actually filing into the
direction/year/month structure for van Oepen today**, not just the new outgoing piece. The 7 Dec
note's "Book-keeping's half ... built, tested, deployed to production" was accurate about the code
but overstated what's actually active for this client; corrected here rather than left standing.

Status: open. Needs, in order: (1) switch van Oepen's `storage.filing_targets` to
`channel_root_by_direction_year_and_month` and `names_tried_on_a_clash` to something real (book-
keeping config, not a code change) for the incoming side; (2) build the equivalent
direction/year/month path logic into the Hub's own `outgoing-invoice-filing` for the outgoing side,
since it has no shared code with book-keeping's filing_targets module; (3) fix the Hub-side
collision handling to use a counted-up name instead of blind lookup-by-filename, ideally mirroring
book-keeping's own proven pattern rather than inventing a new one.

(3) done, 8 Dec 2026: `outgoing-invoice-filing` now counts up on a collision
(`uploadFileCountingUp()`, `_shared/graph-client.ts`), mirroring `_counted_up`/`_file_it` exactly.
Verified live with a real forced collision (two throwaway invoices, same invoice number): two
distinct files confirmed via the Graph API, no misattribution. Also verified live for the first
time: the Hub UI's filed-link and error+retry row states, including retry correctly producing a
real `(2)` on a genuine re-file collision. Full account in
`.dev/plans/features/outgoing-invoice-filing.md`'s "D.5 fix and Hub UI live test" section.

(1) done, 8 Dec 2026, book-keeping side, config only -- followed `.claude/skills/tenant-settings/
SKILL.md`'s safe-write procedure exactly (read+back up both rows, change in memory, assert the
diff before writing, write the client row directly, write the admin row only through
`admin_save_tenant_config`, verify through the loader afterward, confirm every other tenant still
composes and that nothing else moved -- all done, all passed). Van Oepen's live
`tenant_settings.config` now has four changes, not the two originally scoped -- two more were found
necessary by reading the actual call chain rather than assuming the first two were sufficient:
- `storage.filing_targets`: `''` -> `'channel_root_by_direction_year_and_month'`
- `storage.names_tried_on_a_clash`: `1` -> `3`
- `storage.filing_target_settings`: unset -> `{"direction_folders": {"eingang":
  "01_RECHNUNGEN_EINNAHMEN", "ausgang": "02_RECHNUNGEN_AUSGABEN"}}` -- without this,
  `channel_root_by_direction_year_and_month`'s own `DEFAULT_DIRECTION_FOLDERS` would have produced
  English folder names (`incoming`/`outgoing`), not Fabian's literal D.1 names. Traced
  `pipeline_stages._targets_for`'s own signature-introspection to find this key, not guessed.
- `rules.thresholds.check_own_company_as_issuer`: unset (defaults `false`) -> `true`. Necessary,
  not optional: `direction` for every document comes straight from `i.extracted ->> 'richtung'`
  (`adapters/db/receipt_store.py`), the same AI-extracted field the 3 Dec investigation already
  caught "misfiring on 5 real documents" -- switching on direction-based folder routing without
  this would have risked silently filing a real document into the wrong branch (exactly what D.1
  says not to do), not just left it unsorted. This threshold (`core/rules/packs/german_invoice/
  thresholds.py`) corrects `richtung` to `"ausgang"` whenever the document's own issuer field
  matches one of the tenant's own known company names -- grounded in document content, not a
  guess, and the one lever already built for exactly this problem, just never turned on for this
  tenant. `npm`-equivalent checks run clean: `pytest -m "not live and not db"` (all green),
  `ruff check .`, `lint-imports` (3 contracts kept, 0 broken) -- config-only, no code touched, so
  this mainly confirms nothing else broke.

Still fully open: (2), the Hub's own outgoing-invoice-filing path has no direction/year/month
folder logic at all, and shares no code with book-keeping's `filing_targets` module -- the config
fix above only reaches documents arriving through book-keeping's own channels (incoming mail,
GetMyInvoices, scan folder), not commission invoices the Hub creates itself.

(2) done, 8 Dec 2026, Hub side. Started from another session's own first pass at the same
problem (already had the right shape -- `ensureFolder`/`ensureFolderPath` mirroring book-keeping's
own `graph_drive/client.py::ensure_folder`, the direction/year/month path reading the SAME
`tenant_settings.config` book-keeping's half now writes) -- reviewed it, found and corrected two real
issues before it ever ran live:
- A config-path issue: read `config.filing_target_settings`, but the real live shape is
  `config.storage.filing_target_settings` -- confirmed by direct query before trusting the code.
  Caused a completely silent failure (no `filing_error`, no claim release, the row just sat there
  forever) because the check ran before the claim step; moved it to run after, same as every other
  failure in this function, so a real misconfiguration is now visible and retryable like anything
  else.
- `directionFor()` correctly implements the referral_credit exception (eingang despite the Hub
  creating it, exactly as Fabian's D.1 names it) -- not yet reachable live since credit notes are
  still off, but written now so the one real exception is never forgotten later.

A third thing was attempted and then deliberately reverted: a content-hash "recognize my own
crashed prior upload" check, to stop a retry-after-a-crash from creating a harmless extra numbered
copy. Built, live-tested, found Graph doesn't return `sha256Hash` on this tenant's drive (only
`quickXorHash`, no Web Crypto equivalent), rebuilt against a direct content download+hash instead,
got that working too -- then caught that this entire direction contradicts book-keeping's own
proven rule (`core/engine/publishing.py`'s `_file_it`/`_counted_up`): one rule for every clash, no
self-recognition special case, "both files stay, neither is overwritten," full stop. Removed it
entirely rather than ship a inconsistency between the two halves of the same pipeline -- a
crash-then-retry producing one extra numbered copy is the accepted cost of that simplicity
everywhere else in this system, not a gap specific to this path.

Live-tested end to end, independently verified via direct Graph calls each time (not the
function's own response), all test data fully cleaned up afterward:
- `ausgang` (commission) -> `01_RECHNUNGEN_EINNAHMEN/2027/06_2027/`.
- `eingang` exception (`referral_credit`) -> `02_RECHNUNGEN_AUSGABEN/2027/07_2027/`.
- True collision, two different invoices, same name, inside the new nested structure -> counted
  up correctly (`name.pdf`, `name (2).pdf`), both files independently confirmed distinct.
- Crash-then-retry -> confirmed it now behaves exactly like book-keeping's own rule: a clean
  `(2)`, no error, no data loss, nothing stuck.
- No-binding company -> clean skip, nothing attempted, nothing left in an inconsistent state
  (tested in the round before this one, unaffected by these changes).

Committed on `dev` (`108a230`), merged into `van-oepen`, already deployed live during testing
(production edge function matches this exact code). `deno check`/`deno lint` clean on both
changed files.

Status: both halves of D.1/D.2 are now built, live, and independently verified for the first
time -- book-keeping's incoming side and the Hub's own outgoing side. What remains open from the
original spec: D.5's name-collision rule is proven on the Hub side (live-tested) but only
config-verified, not live-tested, on book-keeping's side (see the 8 Dec note above). Outside D.1/
D.2/D.5 entirely: `Sites.Selected`-alone still unproven (Section 2 of Fabian's 8 Dec message), and
confirming this with him now that both sides of the structure are real.

Addressed Fabian's 3.1 directly, 8 Dec evening: he asked specifically for the real company's real
filing destination to be exercised by a real invoice through the real production path, not just
book-keeping's CLI against temporary documents. Did exactly that, end to end, using the existing
multi-permission token (not Sites.Selected alone -- that proof is still the separate, open item
above): created one new, otherwise-empty root folder via a direct Graph API call
(`TEST-FILING-DELETE-ME`), picked it in the real company's own edit screen using the real
site/folder picker (confirming it reads live from Graph, since the just-created folder showed up
immediately alongside the real folders), saved, then created one real outgoing-invoice row
(`kind: null`, `source: "test-filing-verification"` -- deliberately not `'commission'`/`'app'`, so
neither Lexware auto-push trigger in `0037`/`0098` could fire) with a real file in storage, and
called the real, deployed `outgoing-invoice-filing` function against it exactly as production
would. Result, independently confirmed via a direct Graph call afterward, not the function's own
response: `01_RECHNUNGEN_EINNAHMEN/2026/12_2026/` did not exist before this call and was built
automatically, with the file correctly inside it -- proving `ensureFolderPath` builds the full
nested structure from a genuinely empty start, on the real company, through the real function, not
a synthetic harness. Fully cleaned up after: the SharePoint test folder deleted (Graph `DELETE`,
204), the test DB rows deleted, the test storage object deleted, and the company's
`outgoing_invoice_filing_binding` reverted to the real production folder -- confirmed back to its
original value. Nothing test-shaped left anywhere.

Fabian, 9 Dec 2026 (see `.dev/client/conversation/2026-12-09-1045-client.md`): again claimed the
filing folder is empty/lost, citing `companies.filing_folder` and
`outgoing_invoice_filing_folder_id` both being `NULL`. Checked live before acting on it: both
genuinely are `NULL` -- but they are the dead/unused columns, exactly the same confusion as his 8
Dec message already documented above (`filing_folder` is the incoming/Dropbox column, not outgoing;
`outgoing_invoice_filing_folder_id` is the newer structured column the upload code never reads or
writes). The columns the live `outgoing-invoice-filing` function actually resolves against --
`outgoing_invoice_filing_site_id`, `_site_name`, `_path`, `_binding` -- are all still populated for
Immobilien van Oepen GbR, confirmed live, unchanged since the 8 Dec test cleanup reverted them to
their real production value. Nothing was touched; filing remains working. A correction was drafted
back to him rather than making any change here -- see
`.dev/client/conversation/draft-reply-2026-12-09-1045.md`.

Fabian, 9 Dec 2026, 17:22 (see `.dev/client/conversation/2026-12-09-1722-client.md`): the archive
is moving off the current site entirely, to the real team site "Immobilien van Oepen GbR" --
Robin's personal OneDrive turned out to be where their real archive actually lives, and the
current destination (the root communication site) was neither place the client meant. Robin is
making the move himself; Fabian said not to change anything until he confirms it is done.

Checked three things before the switch, all verified directly against live code and data, not
assumed:
- Private_hold documents do NOT currently bypass filing going forward -- `receipt_store.py`'s
  `pending_publication()` already has `and not i.private_hold`. But the 13 that exist were filed
  by the normal run at 10:00 on 8 Dec, four hours before the private-alias reprocess flagged them
  at 14:02 that same day -- confirmed from each document's own `document_files`/`processing_log`
  timestamps. Fixed live: deleted all 13 SharePoint copies via a direct Graph call, verified gone
  with a follow-up GET (404 on every one), and soft-deleted the matching `document_files` rows.
  The original copies in the Hub's own storage were never touched.
- What remembers the destination is not just `channels.settings` (3 rows) and the company's own
  `outgoing_invoice_filing_*` columns. `channel_folders` (one row per channel: `email_imap`,
  `getmyinvoices`, `hub_upload`, role `'filed'`) holds the actual resolved `driveId!itemId` that
  `filing_targets.py::channel_root()` reads -- confirmed by reading that function directly, it
  never touches `channels.settings` at all. Changing the settings alone does nothing; this table
  is the one thing that actually decides where a document goes.
- The Hub/book-keeping auto-creates the year/month/direction subfolders on an already-bound root
  (proven by the 8 Dec live test above), but never discovers or creates the top-level root folder
  itself -- that still has to be picked by hand on the new site, the same one-time step as before.

Replied to Fabian (`.dev/client/conversation/2026-12-09-1857-reply.md`) that he and Robin only
need to update the three channel settings and the company row; the `channel_folders` piece is on
us, not something Robin has to touch.

**Open commitment, not yet done**: once Fabian confirms Robin has picked the new folder, update
all three `channel_folders` rows (role `'filed'`) to the new `driveId!itemId`, and remove the old
rows so nothing is left pointing at the old site. Longer term, raised with the user this session:
book-keeping currently has no single source of truth for this destination (`channels.settings` is
a label nothing reads, `channel_folders` is the only thing that matters, and nothing keeps them in
sync) -- the proper fix is making the incoming-filing destination follow the same Hub-side column
the outgoing side already uses (`companies.filing_binding`, the "company library" strategy),
instead of the channel-based path van Oepen is on today, which depends entirely on book-keeping's
own admin panel and has no Hub-side equivalent at all. Not started; this is its own piece of work
in the book-keeping repo, not a Hub change.

Fabian, 10 Dec 2026, 10:47 (see `.dev/client/conversation/2026-12-10-1047-client.md`): asked three
facts about the 13 private documents' shared-folder exposure -- which folder, who could see it,
over what period. Checked directly via Graph, not guessed:

- **Which folder**: `Belegkopien`, inside the default "Freigegebene Dokumente" (Shared Documents)
  library of the `Kommunikationswebsite` site -- the exact same site filing points at today,
  confirming Fabian's own deduction from Robin's SharePoint Admin Center screenshot.
- **Who could see it**: the folder has no unique or restricted permissions of its own -- it
  inherits the site's three default sharing groups (`Mitglieder von Kommunikationswebsite`,
  `Besitzer von Kommunikationswebsite`, `Besucher von Kommunikationswebsite`) plus the tenant's
  Global Administrator group. Anyone with ordinary access to that site could have opened it. Could
  not go further and name the actual people in those groups -- that needs a Microsoft Graph
  permission (reading group/site membership) this app does not currently have; flagged to Fabian
  rather than guessed.
- **Over what period**: filed 8 Dec 2026 at 10:00 (confirmed via `document_files.created_at`),
  removed 9 Dec 2026 at 17:4x (this session's own cleanup) -- just over 31 hours.

Technical clarification from Fabian, same message: the folder picker cannot list sites
(`/sites?search=*` still `403` under `Sites.Selected`, confirmed), but a site CAN be addressed
directly by its known URL (`resolveSharePointSite()`/`findSharePointSite` in
`drive-folders.server.ts`, address `immobilienvanoepengbr995.sharepoint.com/sites/
ImmobilienvanOepenGbR`) -- once resolved, `listSharePointFolders` walks it normally. This removes
the "someone has to pick the folder by hand, blocked on listing" concern from this session's own
9 Dec note: listing is blocked, addressing by known URL is not. Not yet exercised against the new
team site live -- the site has not moved yet, Robin still to confirm.

Access-restriction point raised, same message: if every broker is a member of the Microsoft 365
team backing the new team site, the accounting archive becomes visible to all of them once filing
points there. Fabian is asking Robin; if the answer is "everyone", filing would need to go into a
restricted-access document library on that site instead of the default one. Not yet actionable --
waiting on Robin's answer. Worth checking on this side once known: nothing in the Hub's or
book-keeping's own filing code assumes the default library specifically, the binding is just a
`driveId!itemId` pair, so pointing it at a different (restricted) library on the same site should
need no code change, only a different id -- not yet proven live, flagged as an assumption to verify
when the real id is known, not stated to Fabian as settled.

**Correction to the 9 Dec note above and to the 9 Dec reply sent to Fabian, found and checked
directly just now, not re-trusted:** the "channel_folders piece is on us, not something Robin has
to touch" claim was wrong, and has been wrong since before that message was sent. Read
`src/components/inbox/filing-destination-section.tsx` directly (built 8 Dec, commits `e13098d`/
`55ac825`/`4c07fe0`, already live in production since before the 9 Dec reply): its own `save()`
function writes the site/account to `channels.settings` AND calls `useSaveChannelFolders`, which
writes the real `driveId!itemId` binding straight into `channel_folders` (role `'filed'`) in the
same action -- the exact table `channel_root()` reads, confirmed again directly in
`filing_targets.py`. The 9 Dec note's own investigation only checked what book-keeping reads, never
checked what this existing save button writes, and concluded someone has to update
`channel_folders` by hand because a different, *unrelated* finding (channels.settings alone does
nothing) was true. Both findings were individually correct; the conclusion drawn from them was not.

Confirmed live, not just in code: the permission gating this screen
(`sources.filing_destination`) has `feature_settings.enabled: true` for this tenant, and is granted
to every real role (`bookkeeper`, `assistant`, `supervisor`, `admin`, `super_admin`, `broker`,
`tax_advisor`). The same is true for the company-level picker's own permission
(`outgoing_invoices.sharepoint_filing`). Neither is a theoretical capability sitting in the code --
both are fully live and reachable today.

Checked book-keeping's own source directly too, specifically for the "one more place that
remembers the old folder" idea this session almost repeated for a third time: no match for
`site_id`/`site_url`/`sharepoint_site` anywhere in `composition/config/` or `adapters/outbound/`,
and `tenant_config.filing_target_settings` only ever holds folder *names*
(`direction_folders: {eingang: "...", ausgang: "..."}`), never a site or folder identifier. No
caching of a resolved site/folder anywhere in `adapters/outbound/` or `adapters/inbound/
graph_drive/`. There is no third place. Book-keeping reads `channel_folders`/`companies` fresh from
this Hub's own database on every run, nothing cached, nothing duplicated on its side.

**Corrected picture, replacing the 9 Dec "open commitment":** once the new site/folder exists,
Fabian or Robin can point BOTH destinations there themselves, entirely through the Hub --
"Document sources & filing" for the three incoming channels, the company's own edit screen for
outgoing -- and book-keeping picks up the change on its very next run. Nothing needs to be done on
our side at the database level for either piece. The only thing still genuinely on us is the final
proof once they've done it: run one real document through and confirm, using the filing-failure
record built this session, that it landed in the new place.
