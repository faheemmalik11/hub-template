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
