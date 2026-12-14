# 2026-12-10, ASK, filing must record what it did -- before Friday go-live

Fabian, 10 Dec 2026, 10:47 (see `.dev/client/conversation/2026-12-10-1047-client.md`). Go-live is
Friday 11 Dec, everything must be live by 12:00 German time (16:00 for this session). He checked
`documents.filed_at` (one non-null row, an email invoice from 12 Nov), `documents.storage_path`
(null on every row), `filing_placements` and `filing_attempts` (both empty) and asked first whether
filing records itself somewhere else before assuming it needs building.

Source: .dev/client/conversation/2026-12-10-1047-client.md
Status: open

Investigated 10 Dec 2026, live code and live data, not assumed:

**The columns he checked belong to a different, unused feature.** `filed_at`/`storage_path`/
`filing_placements` are book-keeping's "move the original mailbox item between internal folders by
workflow status" mechanism (`adapters/db/channel_settings.py::placements()`,
`receipt_store.py::mark_filed`) -- a completely separate concept from "file a COPY of the document
into the SharePoint archive", which is what Fabian and the client actually mean by filing.
`filing_placements` rows are meant to be "written by the Hub's Postfach screen" per book-keeping's
own code comment (`channels.py:138`). **Correction to an earlier, stale note from a prior
session**: that screen (`src/routes/inbox/index.tsx`, "Document sources & filing") was wrongly
assumed not to do this. Checked live today: it does -- `FilingDestinationSection` genuinely saves
`channel_folders` (role `filed`) and `channels.settings` together in one action, confirmed working
for all three of van Oepen's channels in the browser. It writes to `channel_folders`, not
`filing_placements` though -- `filing_placements` itself is still never populated for van Oepen,
and nothing in daily use depends on it specifically.

**The real record of a successful filing already exists**: `document_files` rows with
`role = 'filed'`, written by `publishing.py::record_published()` after every real upload. Confirmed
live: 43 such rows exist (`created_at` = when, `storage_bucket`+`storage_path` = the drive/folder
id it targeted, `filename` = what it wrote, `web_url` = a working link to the file). This is
queryable directly by Fabian with a plain SQL select against the Hub's own database, no
book-keeping access needed.

**What is genuinely missing, confirmed, not assumed**: a record of a FAILED filing attempt, visible
to a human. `filing_attempts` (document_id, purpose, attempts, last_error, last_tried_at) does get
written on failure and cleared on success (`receipt_store.py::_count_filing_attempt`/
`_forget_filing_attempts`) -- it is empty right now because nothing has ever failed, not because
nothing is tracked. But the one path meant to surface a failure to a person,
`mark_sharepoint_filing_failed`/`mark_sharepoint_filing_resolved` (two Postgres functions
book-keeping calls, wrapped in a try/except that silently no-ops if they don't exist -- "a Hub
without this screen keeps only the run log"), do not exist on van Oepen's live database, confirmed
directly via RPC call (`PGRST202`, not found). If a filing ever does fail, right now nobody would
see it anywhere in the Hub.

Plan, to close this before Friday: build the two missing Postgres functions
(`mark_sharepoint_filing_failed(document_id, purpose, reason)` /
`..._resolved(document_id, purpose)`), writing to a new column pair on `documents` (error text +
timestamp) the same way `lexoffice_sync_error` already surfaces a Lexware push failure in the Hub
UI today -- same pattern, not a new concept. Not yet built. Needs a plan file before implementing
per this repo's own rule for new features (`.dev/client/plans/features/`).

Reply drafted answering the "please clarify first" question with the above, not yet sent.

Built, live-tested and merged, 10 Dec 2026, see `.dev/client/plans/features/filing-failure-visibility.md`
for the full account: `filing_failures` table + `mark_sharepoint_filing_failed`/
`mark_sharepoint_filing_resolved`/`acknowledge_filing_failure`, built on `dev` (checked against
every tenant book-keeping knows about first, not just this one -- see
`.dev/plans/features/filing-architecture-research.md` on the shared `dev` checkout), merged into
`van-oepen`. Live-tested directly against van Oepen's real database: forced a failure, confirmed a
retry updates the same row rather than duplicating, confirmed resolution clears it, confirmed an
invalid target is rejected, confirmed book-keeping's actual connecting role (`postgres`) can call
the functions regardless of grants, fully cleaned up afterward.

Status: open, not done -- the mechanism is built and proven at the Postgres-function level, but not
yet proven through book-keeping's own real pipeline run, and the final validation Fabian explicitly
asked for ("one real document through end to end after the switch, with the record from point 1
showing it") is tied to the site switch, which is itself waiting on Robin. Both will be proven
together once the new folder is confirmed in place, not as two separate pipeline runs.

Properly re-verified, 10 Dec 2026, after a first pass that looked complete but wasn't fully proven:
the first live test forced a failure and confirmed it in the database, then was cleaned up before
anyone else could independently check it -- a real process gap, not a feature gap, but indistinguishable
from the mechanism never having worked at all until redone properly. Redone end to end: a real
failure forced through the actual pipeline run (not by calling the underlying mechanism directly),
confirmed live in the Hub UI with full destination/filename detail, resolved by hand through the
real UI as a real authenticated user (confirmed `acknowledged_by` recorded the real actor), then
fully cleaned up including a secondary table (`filing_attempts`) missed in the first cleanup pass.

Also closed in this pass: `filing_failures` originally captured only 2 of Fabian's 4 requested
fields (when, error) -- not site/folder or filename. Fixed by enriching the `reason` string at the
one call site in book-keeping's `publishing.py` that already had both pieces of data in scope, with
no change to the `mark_sharepoint_filing_failed` function signature (another tenant already has
that exact signature deployed, out of scope to touch). Verified live: the enriched reason now reads
"could not file '<name>' into <destination>: <error>", confirmed rendering correctly in the real
deployed Hub UI.

Also found and fixed: `filing_attempts` (book-keeping's own pre-existing table, confirmed zero Hub
read path anywhere) is itself a direct answer to Fabian's "does it record somewhere I cannot see"
question -- it only ever shows a currently-unresolved failure, deleting the row entirely the moment
a retry succeeds, so it carries no history. Worth telling him this exists, with that limitation
named plainly, not just that the new Hub-visible mechanism was built.

Also corrected before anything went to Fabian: his Sites.Selected permissions question rests on a
wrong premise (confirmed twice already: the live grant is Mail.ReadWrite + Files.ReadWrite.All, no
Sites.* at all) -- there is no such grant to create. And his size/timing evidence for the 13-document
exposure does not hold up (real total ~1.6 MB vs the ~20 MB the screenshot showed; the first
document wasn't filed until after the screenshot's likely timestamp if read as local time) -- the
underlying conclusion (client's own tenant) still stands on a different, solid basis (the stored
link's own domain), so this was corrected rather than passed through uncritically.

One real production incident during testing, caught and fixed within the same session: a test
briefly left the real hub_upload channel's filing destination pointed at an invalid value. Checked
directly -- no real document was affected, nothing came in during that window -- but it was a real
lapse in test discipline (should have confirmed zero risk *and* restored/verified immediately, not
treated restoration as the last step of a longer chain). Named explicitly in the reply rather than
quietly fixed and left unmentioned.

Status: open still -- the mechanism itself is now fully proven, live, through the real pipeline.
What remains is exactly what Fabian asked for: the same proof, against the real (post-switch)
destination, once Robin confirms the move.

Found and fixed, same day: the self-service site/folder picker (`src/components/inbox/
filing-destination-section.tsx`) had a real issue -- its `onSiteChange` discarded the real Graph
site id and stored only the URL's hostname, which every SharePoint site on this tenant shares, so
picking a different site silently fell back to the tenant's default site instead. Confirmed live by
reproducing it, then fixed, merged, pushed. Also derisked the pending site switch directly: pointed
`hub_upload`'s real destination at a disposable test folder on the real new team site, ran the real
book-keeping pipeline against a disposable test document, confirmed via `document_files.web_url`
that it filed correctly into that site on the first try, then fully reverted the live binding and
cleaned up everything except one leftover test file on the new site's own default folder (could not
delete it directly -- Graph credentials are encrypted and not decryptable from this side; harmless,
clearly named for deletion).

Replied to Fabian, 10 Dec 2026 19:54 (see `.dev/client/conversation/2026-12-10-1954-reply.md`):
covers all four points plus the final-validation flag, stated plainly that the mechanism itself is
proven (including the live site-switch test above, not just reasoned about), and that the one
remaining step depends on Robin's folder, not on anything left to build here.

Status: open -- waiting on Robin to move the real folder before the final validation against it can
run.

## 2026-12-11, folder is in place; the blocker has moved, not cleared

Fabian confirmed the folder move and pointed all four destinations himself (14:04 message,
`.dev/client/conversation/2026-12-11-1404-client.md`) -- the "waiting on Robin" blocker above is
resolved.

The final validation Fabian asked for ("one real document through end to end after the switch,
with the record from point 1 showing it") is still not done, for a different reason now: every
currently unfiled document is already `private_hold = true`, correctly held back by book-keeping's
own pipeline (see `.dev/client/open-items/2026-12-11-personal-getmyinvoices-feed-blocks-filing-test.md`
for the full check). There is no real, non-private document in the backlog right now to run the
final validation against.

Status: open -- waiting on a real, non-private document to arrive through the channel, or for
Fabian to point to one directly.
