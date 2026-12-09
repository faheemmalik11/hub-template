---
name: book-keeping-integration
description: How this Hub links to book-keeping (the pipeline) and its separate admin registry — the three different databases, which of book-keeping's TWO config rows actually wins for a live client, the "Run now" request-queue pattern, why the Hub can never hold a mailbox password, how book-keeping's own migrations get applied per client (by hand, not automatically), and how to test a filing fix end to end from this side. Load before touching anything mailbox/pipeline/run-now/folder-browsing/filing shaped, before assuming a book-keeping feature is live for a given client, or before a setting looks right in book-keeping's admin panel but the pipeline behaves as if it is not.
---

# book-keeping integration

book-keeping is a sibling repo (`../book-keeping` locally), not a package in this one. It has its own
`CLAUDE.md` and its own `.claude/skills/` — `tenant-settings`, `filed-copies`, `tenant-scheduling`,
`document-procurement`, `database-schema`, `codebase-map`, `session-start`. **Load the matching one
there before reading pipeline internals here** — this skill documents the seam between the two repos,
not book-keeping's own machinery, which it already documents well.

## Three different databases, never confuse them

1. **This Hub** — a client's own Supabase project. Reads/writes `channels`, `channel_folders`,
   `tenant_settings`, `pipeline_runs`, `processing_log`, `documents`. Also, unlike what you'd guess,
   **does physically hold the client's real credentials** (mailbox password included) in its own
   `public.credentials` table — just one the Hub's own app code has no way to read (below).
2. **book-keeping** — the Python pipeline, its own server, cron-driven. Not in this repo.
3. **book-keeping's admin registry** — a *separate* Supabase project altogether
   (`book-keeping-admin-dashboard`), holding every tenant's `TENANT_DB_URL`, schedule, and a second,
   independently-encrypted copy of the same credentials. The admin panel
   (`book-keeping-wt.vercel.app`) talks to this directly.

A client's own project and the admin registry are not the same database — but credentials are
deliberately kept in **both**, not registry-only. Check `public.credentials` on the client's own
project before claiming a secret "isn't in their database."

## Why the Hub still can't read the credential sitting in its own database

Two layers, not "which database": (1) `public.credentials` has RLS on with **zero policies** —
the Hub's `anon`/`authenticated` PostgREST keys get nothing from it, ever; only a service-role
connection bypasses that. (2) Even then, `value` is Fernet ciphertext (a `"v2.…"` envelope), keyed
per-tenant, and that tenant key is itself encrypted with `SECRET_ENCRYPTION_KEY` — which lives only
in book-keeping's own server config, never in a Hub's `.env` or code. No path to the table, and no
path to the key, even if there were.

## The hard rule this exists to stop you re-learning

**Never assume a book-keeping-dependent feature is live for a given client.** `pipeline_run_requests`
(the whole "Run now" mechanism) does not exist on every client's database — it is a book-keeping
migration (`migrations/tenant/0009…`) applied **by hand, per client**, not automatically on
provisioning and not something any book-keeping CLI command rolls out for you (checked: no command
in `src/cli/main.py` reads `migrations/tenant/`). Check that client's own live schema
(`supabase db dump --linked --schema public`, after `supabase link --project-ref <ref>`) before
building on top of a table/column/RPC you expect to be there.

## Why the Hub can't browse an IMAP mailbox's folders live

Not because the password is missing from its database — it's RLS- and encryption-locked, per above.
Separately, this repo's folder-browsing code (`src/hub/adapters/document-sources.ts`,
`providerSupportsFolderBrowsing()`) only ever calls Microsoft Graph; there's no IMAP folder-listing
code here, and none in any sibling Hub either (checked `staeyhub` directly). book-keeping itself
*does* have working IMAP folder-listing code (`ImapMailSource.folders()`) and already holds the key
to decrypt the credential — the fix is extending the "Run now" request-queue pattern with a new
request kind so book-keeping does the connecting on the Hub's behalf, not giving the Hub the password
or the decryption key.

## book-keeping has two config rows for one client; only one of them is live

Its admin panel edits `tenant_config`, in its own admin-registry database. For a live client that
is usually not what a run reads. `bootstrap.the_registry_names_the_tenant` layers that client's
**own** `tenant_settings` row (one row, in that client's own Supabase project — the same project
this Hub uses) on top, and if that row is non-empty, it is the whole answer; the admin row is not
read again. Every live client has a populated `tenant_settings` row. Editing `tenant_config`
by hand changes nothing such a client's run sees.

If a setting looks right in the admin panel but the pipeline behaves as if it is off, check that
client's own `tenant_settings.config` before assuming the code is wrong. book-keeping's own
`tenant-settings` skill has the full mechanics — the layering order, and the safe way to change one
setting by hand (read both rows, change one key in memory, assert the diff, write through the
admin's own `admin_save_tenant_config` function, never a plain `update`). Load it before changing
any book-keeping behaviour flag for a live client.

## Proving a filed-copy fix actually works, end to end, from this side

The Hub's own `/inbox` "Document sources & filing" screen (`src/routes/inbox/index.tsx`,
`src/kit/pages/document-sources/`, field definitions in `src/hub/adapters/document-sources.ts`)
does **not** configure where a copy of an incoming document is filed, despite the screen's title.
Its `id: "filing"` entry is a Dropbox **source** (reading documents *from* Dropbox, gated by
`PERMISSIONS.sourcesDropbox`) — same word, unrelated feature. The actual filing-destination config
(which service, which SharePoint site, which folder) lives entirely in book-keeping's own admin
panel, per source (`/tenants/<key>/sources/<channel>` → "Where a copy is filed"); there is no
Hub-side screen for it.

To check a filing fix end to end, from this side:

1. Upload a real test document through the Hub's own Incoming-invoices "Upload document" screen —
   the only source kind whose row the Hub writes directly, so it needs no mail/portal setup.
2. `cd ../book-keeping && .venv/bin/bookkeeping run --tenant <key> --channel <channel_key> --env .env`
   — reads, extracts (OCR + AI) and files in one pass, if `deliver` and the `publish`/`refile`
   stages are on for that client (see the config-layering section above).
3. Do not trust the CLI's own "done" count as proof on its own. Verify independently: a direct
   Microsoft Graph `GET /drives/{driveId}/items/{folderId}/children` call against the real
   `driveId!itemId` binding (`channel_folders.external_id`, role `filed`) in that tenant's own
   database — the file has to actually be there, named by the convention.

## A second "same word, different feature" trap: `filing_folder` vs `filing_binding`

`companies`/`properties` carry two more filing-shaped columns, easy to assume are a matched pair —
they are not.

- **`filing_binding`** is real and book-keeping-native: defined in book-keeping's **own** schema
  (`schema/0003_master_data.sql`, not just the vendored `schema/hub/` mirror) and read directly by
  `adapters/outbound/filing_targets.py::company_library()` — a registered filing-target strategy
  (`company_library`, `company_library_or_the_channels_folder`, set per-tenant via
  `storage.filing_targets`, same mechanism as the "Filing target layout" section of book-keeping's
  own `codebase-map` skill). Never remove it; a tenant using either of those two strategies depends
  on it.
- **`filing_folder`** is hub-template-only: it does **not** appear in book-keeping's own
  `schema/0003_master_data.sql` at all, only in the vendored `schema/hub/` copy
  (`sync_hub_schema.py`'s own docstring: "a tenant database is defined in hub-template, not here").
  Grepped book-keeping's entire Python source for the literal column name: zero hits. The Hub's own
  company/property edit screens read and write it (a readable-path breadcrumb over a raw Dropbox
  folder id), but nothing downstream ever consumes it, and nothing bridges it to `filing_binding`
  either — picking a folder in that picker has no effect on where anything actually gets filed, for
  any client, today. Confirmed and removed from hub-template 9 Dec 2026 (the UI, the type, the
  column); book-keeping's `schema/hub/` mirror picks up the removal next time someone runs
  `sync_hub_schema.py`, not something to hand-edit on that side.

The lesson, not just the specific columns: two columns that *look* like a pair (same table, same
"filing" prefix, selected together in `src/data/properties/properties.ts`) can have completely
different owners and completely different reality. Check which repo's own native schema (not a
vendored mirror) defines a column, and grep for the literal column name in the pipeline's actual
source, before assuming either half of a pair is used the way the other is.

## The one channel a Hub has to ask book-keeping anything

The Hub writes a row in its own database (`pipeline_run_requests`, via the `ask_for_a_run` RPC);
book-keeping's `serve --listen` is woken by a `pg_notify` trigger and answers on the same row. This
is the *only* path — book-keeping has no inbound port a browser app can call. Any new "ask
book-keeping to do X" feature should extend this same pattern, not invent a second channel.

## Multi-tenancy, one sentence each

- `bookkeeping due` — one crontab line, checks the admin registry every minute, launches each due
  tenant in its own process so one client's backlog never delays another.
- `bookkeeping serve --listen` — a long-running process polling every tenant's own
  `pipeline_run_requests` for "Run now" presses.
- Every path funnels through the same `one_channel` function — `serve` and the schedule are two
  entry points into identical work, never two implementations that can drift apart.
- No per-client code branch exists in book-keeping — only per-client *data* (admin registry config)
  and per-client *presence* of a given `migrations/tenant/*.sql` file's effects.
