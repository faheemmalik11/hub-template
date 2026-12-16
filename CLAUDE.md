# CLAUDE.md — Hub template (front-end)

Guidance for Claude Code when working in this repository.

## What this repository is (READ FIRST)

**This is the template a new client's Hub is cloned from**, not a client's Hub. It is a copy of the
most complete Hub we run, with its environment, its build and its git history removed. Everything
below still describes how the code works, because the code is that Hub's code.

- A new client starts as a clone of this folder, with **every UI feature present and switched on**.
  What that client does not use is switched off from the admin panel, never by editing their code.
  Deleting a screen here to suit one client is a fork, and forks are what this template exists to
  prevent.
- Where this is going, and the decisions and phases behind it, is now `.dev/DECISIONS.md` and
  `.dev/STATUS.md`, with the full original reasoning kept at `.dev/history/feature-catalogue/`
  (`direction.md` first, then `decisions.md` and `phases.md`) for anything more detailed than
  those two files give. The `ui-features` skill is the working summary of it.
- **One skill per module**, under `.claude/skills/module-*`: what it is, the keys a client switches,
  its screens, the files it alone owns, the tables and functions it touches, and the order to port
  it in. Start at the `modules` skill for the map, then load the one for the module you are in.
- `.dev/history/template-setup/hub-template.md` records what was stripped out of the clone and
  what a new client still needs: its own Supabase project and `.env`, its own brand and locale,
  its own catalogue seed.

### A client can be a branch of this repository, not only a clone of it (READ THIS TOO)

Decided 2026-11-06, first done for van Oepen. The clone model above still describes several existing
clients' own repositories, and nothing here retires those. But a new client, and any existing one
being brought in, can instead be **a long-lived branch of this repository**, off `main` or `dev`:

**The order of work, every time:**

1. `dev` is the one, latest, shared codebase. Generic work starts here, in the main checkout, never
   in a client's own worktree. Commit it on `dev` and test it there — typecheck, lint, run the
   app — before it touches any client.
2. Each client branch has its own worktree (`.worktrees/<client>/`), checked out on its own branch,
   not on `dev`. Once `dev`'s commit is proven, go into that worktree and `git merge dev` to pick it
   up — local, not a GitHub round trip, since every worktree shares this repository's own git
   history. Nothing pushed until the whole thing is ready.
3. Only a client's own brand (`src/config/brand.ts`, the `--brand*` ramp in `src/styles.css`,
   `public/brand/*`, `public/favicon.ico`) or a genuine one-off for that client alone belongs only in
   their worktree, on their own branch — never on `dev`. Rule 2 below (never write a client's name)
   applies to `dev` and every other shared branch, never to a client's own branch — their name is the
   whole point of their brand files. Their catalogue choices (`feature_settings`) are data in their
   own database either way, not something the branch carries.
4. Only once the worktree is synced with `dev` and the client's branch is ready, sync it outward:
   push the branch to `origin`, and if that client still keeps their own separate deployed repo, run
   `scripts/client/push-client-repo.sh <client-key>` to mirror it there too.

**Live-testing a change against a client's own running dev server, before it is committed**: while a
fix is still being shaped on `dev` and not yet ready to commit, copying the edited file straight into
the client's worktree (`cp`, not `git merge`) lets their already-running `vite dev` server hot-reload
it immediately, so it can be clicked through on that client's own branded, real data before the change
is considered done. This is a convenience for that iteration loop only, never a substitute for step 2
above: once the fix is settled, commit it on `dev` first, then `git merge dev` into the worktree the
normal way, so the worktree's own git history actually carries the commit instead of a loose,
untracked file left sitting on top of whatever `dev` commit the worktree last merged.

**The reverse direction, just as strict**: find something to fix while in a client's worktree that
is not that client's name, brand or data? Fix it on `dev` first (step 1), then merge `dev` into the
client branch to pick it up (step 2). Never fix it only on the branch you happen to be in — that is
exactly the drift this model exists to prevent, and it is rule 4 below. A feature built for one
client that turns out to be worth having generally goes the other way: cherry-pick or merge the
client branch's commits into `dev`, stripped of that client's name and data, same as any clone's own
fix would be — van Oepen's commission/bonus/CRM-sync feature set reached this template exactly this
way.

`.env` is never committed on any branch, client or shared — it is local config, pointing whichever
checkout at that client's own Supabase project.

Load the `client-branches` skill before creating a client branch, merging shared work into one, or
porting a client branch's feature back into `dev`.

## Session start

Read `.dev/client/STATUS.md` in full, it is always short, the current snapshot only. Read
`.dev/client/DECISIONS.md` in full, it is an index, one row per file in `.dev/client/decisions/`.
Read the `new`/`open`/`deferred` rows in `.dev/client/OPEN-ITEMS.md`'s index, it is an index too,
one row per file in `.dev/client/open-items/`. Open a specific decision's or item's own file only
when its full detail is actually needed. Verify claims against the actual code, do not trust
these files blindly, they can go stale between sessions. `.dev/client/` is gitignored except
`STATUS.md`, `DECISIONS.md`, `OPEN-ITEMS.md`, `OPEN-ITEMS-ARCHIVE.md`, and the `decisions/`,
`open-items/` and `status/` folders they index, same as the rest of this engagement's real
specifics.

## Decisions

Before making an architectural or product choice that is not obvious from the code, check
`.dev/client/DECISIONS.md`'s index first, it may already be settled. After making one, write a
new file in `.dev/client/decisions/` (see `.dev/client/decisions/README.md` for the shape) and
add its row to the index. Never edit an existing decision file, a changed decision supersedes it
with a new one.

## Client messages

A new message from the client or from Fabian (a briefing, a Slack message, an email, a call
transcript), and any reply sent back, is filed immediately, as the first step, before reading it
closely or acting on anything in it: `.dev/client/conversation/YYYY-MM-DD-HHMM-client.md`, one file per
message, named by date and time, with any assets saved alongside. A reply is the message actually
sent, not a draft. To check the latest message, list the folder and read only the newest file.

Any feature ask or question found in a message gets a line in `.dev/client/OPEN-ITEMS.md`. It does not
stay buried in `.dev/client/conversation/`.

## New features

Write a plan to `.dev/client/plans/features/<feature>.md` first, including success criteria. A
user journey that crosses more than one feature gets its own
`.dev/client/plans/workflows/<name>.md` instead, once it genuinely needs a walkthrough of its
own, not by default. A recurring need to show something to Fabian or the client gets
`.dev/client/plans/demos/<name>.md`. See `.dev/client/plans/README.md` for the shape of each.
Implement only after the plan is written. A feature is not done until its plan file's `Testing`
section is filled in: what was actually run to check it, and the result. Do not mark a feature
done in `.dev/client/STATUS.md` without that.

Track it the moment work starts, not after: mark the task `in_progress` (the session's own task
list, not just `.dev/client/`) as soon as you begin, not retroactively when it's already done. On
completion, update every tracking file in the same pass, not "later": the task list, the plan's
`Testing` section, the item's own file in `.dev/client/open-items/`, its row moving to
`OPEN-ITEMS-ARCHIVE.md`, and `.dev/client/STATUS.md`. A task sitting `pending` while you're
actively working it, or marked done with the tracking files still stale, is the exact drift this
whole convention exists to prevent.

## Documentation triggers

- Touching PropStack sync (`src/lib/crm/propstack.ts`, `supabase/functions/propstack-*`) →
  update `.dev/client/plans/features/propstack-seven-fields.md`.
- Touching due dates or purchase-price write-back (`supabase/functions/propstack-deal-values-push/`) →
  update `.dev/client/plans/features/purchase-price-due-date-propstack.md`.
- Touching Lexware invoicing, webhooks or payment status → add or update a decision in
  `.dev/client/DECISIONS.md`, there is no standing feature plan for this area yet.

## End of session

Write what changed this session to `.dev/client/status/YYYY-MM-DD.md` (a second session the same
day gets `-2`, `-3`, and so on), then overwrite `.dev/client/STATUS.md` with the new current
snapshot, it is never appended to. Move the row of anything resolved in `.dev/client/OPEN-ITEMS.md`
to `.dev/client/OPEN-ITEMS-ARCHIVE.md`, the item's own file stays in `.dev/client/open-items/`,
only the row moves.

## This replaced `planning/communication/`

`.dev/client/` (above) is the active mechanism for this branch, replacing `planning/communication/`'s
`sessions/` and dated-folder convention, which no longer exists on disk. Nothing was lost in the
move: its full content (sessions, dated client messages, client files, deliverables, the offer
and offer-call record) was read and migrated into `.dev/client/history/` on 2026-11-30, see
`.dev/client/history/README.md` for where each piece landed and `.dev/client/DECISIONS.md`'s entry for why.

### A client message arriving while working in the shared checkout instead

Same rule, for when you're working in the main `hub-template` checkout rather than here: identify
which client it's for, file it (and any reply) in their own worktree's `.dev/client/conversation/`
the same way, then add a one-line pointer (which client, which date) in the shared checkout's own
`.dev/CLIENT-POINTERS.md` too — never the content, just the pointer.

### English only, everywhere a developer types (HARD RULE)

No German in identifiers, function or component names, variables, types, filenames, directory
names, i18n keys, column names, status values or config keys. English, always.

German survives in exactly two places, and nowhere else:

- **UI display strings** — the VALUES in `src/lib/i18n/locales/*.ts`. The audience is German.
- **Live client data** — what is already in a client's database. It stays as it is.

URLs are English here too. The template has no users, so it has no bookmarks to break, and a client
merging this gets a redirect from their old path rather than a broken link.

The trap is the middle ground, and it is how German keeps arriving: a new key added to an existing
German block. `access.pageNotAvailable`, never `zugriff.textPage`. If the surrounding namespace is
German, open an English one rather than extend it.

Existing German identifiers are not grandfathered. When you work in a file that has them, rename
them in the same pass. A rename always beats a comment explaining the German word.

### Code explains itself. Comments are the exception (HARD RULE)

Name things so the code reads without help: `unpaidInvoiceCount`, `hasConfirmedBankAccount`,
`documentsAwaitingApproval`. If a reader needs a comment to follow what a block does, the block
needs a better name or to be a named function, not a sentence above it.

- **Do not write comments.** Not headers, not section banners, not restating the next line.
- **One line, only when the code genuinely cannot say it**: a non-obvious constraint from outside
  the code, a deliberate deviation, an ordering that looks wrong but is required. Never two lines.
- Reasoning that a reader will want later belongs in `.dev/DECISIONS.md`, a plan under
  `.dev/plans/`, or the commit message, where it can be corrected. A comment rots in place and is
  then trusted.

The same rule in SQL: a table, column or function named for what it holds needs no explanation.

### The four rules of this repository

1. **Never delete a screen to suit one client.** Switch it off in their catalogue. A screen removed
   here is a fork; a screen switched off is a row.
2. **Never write a client's name here.** Not in code, not in a comment, not in a migration. This
   includes `.dev/`: an analysis that genuinely needs one client's real specifics (their stack,
   their data, a comparison against their codebase) is written on that client's own branch, in
   their own worktree's `.dev/client/`, the same place their brand and their data already live —
   never inline in the shared `.dev/`. What goes in the shared `.dev/DECISIONS.md` or
   `.dev/plans/` is the generic finding, with a reference to where the client-specific detail
   lives (`see <client>'s own branch`), not the client's name or their numbers themselves.
   `.dev/history/feature-portability-audit-1/` is the example: the audit itself is generic (no
   client named anywhere in it); the specific client it was run against is recorded only on that
   client's own branch, not here.
3. **New behaviour ships off by default**, behind a switch, so an existing client's Hub cannot change
   under them when the template moves forward.
4. **A fix that is not specific to one client goes on `main`/`dev`, never only on a client's branch.**
   Fixing it only on the branch where you noticed it means every other client, cloned or branched,
   keeps the bug until someone remembers to port it by hand — the exact drift branches exist to
   avoid. Make the fix on `main`/`dev`, then merge it into the client branch you were working on. If
   you are not sure whether something is client-specific, it almost always is not: a client-specific
   thing is their name, their brand, their data, or a setting in their own database, nothing else.

The direction is the one the pipeline already reached: one shared codebase, and what makes a client
different is data rather than code. There is no separate package: `src/kit/` holds the shared parts
and every client carries the whole thing, switching off what they do not use from the panel.

**The source Hub's project ref is out of the code, not out of the prose.** Every `net.http_post`
now builds its host from the vault — `deployment_secret('project_url')`,
`supabase/schema/0013_scheduled_jobs.sql` — and no `*.supabase.co` literal is left under
`supabase/`, `src/` or `scripts/`. Eight files under `.dev/plans/` still name the old ref in text. They
run nothing, but strike the ref when you next edit one, and never paste a host back into code.

## Language convention (IMPORTANT)

- **Code is written in English.** All comments, new variable/function/component names,
  commit messages, and internal documentation use English.
- **Commit messages are plain and human.** One line, no body, never mention Claude, AI,
  or bots, and never add a co-author trailer.
- **UI-facing text is written in German.** Anything the user sees on screen — labels,
  buttons, headings, placeholders, toasts, empty/error states, badge text — stays in
  German (the app's audience is German-speaking).
- **Exception — database-derived names stay as-is.** Table/column names, and the domain
  types that mirror them (`Beleg`, `Lieferant`, `Gesellschaft`, `gesellschaft_code`,
  `betrag_brutto`, `workflow_status`, …) come from the Supabase schema and remain German.
  Do not rename them.

Rule of thumb: if a string is rendered to the user → German. Everything else → English.

**In this template, German is the source Hub's language, not a law.** A client cloned from here
picks their own locale file. What is fixed is the split: identifiers English, on-screen text from the
locale, never a rendered string typed into a component.

## Project shape

- **TanStack Start** (React 19 + TypeScript) SPA/SSR app — the "Hub" front-end.
- **Supabase (Postgres)** is the shared data layer. This app mostly **reads**; it also
  edits invoices/suppliers and tracks workflow status.
- The **ingestion pipeline** (Outlook/Graph + Dropbox → OCR → AI extraction → Supabase) is **not
  in this repo**. It is the multi-tenant `book-keeping` service
  (`github.com/fabiantscheu-ship-it/book-keeping`; the sibling folder `../book-keeping` locally),
  in which every client is one tenant: shared code, and behaviour picked by that client's row,
  edited in that project's admin panel. Change the pipeline there, never here.
- Package manager: **npm**. Lint: `npm run lint`. Build: `npm run build`.

## Key references

- `.dev/plans/features/project-roadmap.md` — the client's 7-step product vision.
- `.dev/plans/features/eingangsrechnungen-feature.md` — the incoming-invoices screen.
- `.dev/plans/features/hub-action-items.md` — current front-end to-dos.
- `.dev/plans/features/roles-and-access.md` — roles/access/trash feature plan; model example for the
  convention below.
- `supabase/schema.sql` — a real `pg_dump` of the live schema. Refresh it with
  `./scripts/db/dump-live-schema.sh`, never by hand.
- `.dev/plans/features/table-naming-migration.md` — the bookkeeping rename (invoices → documents),
  applied 16.09.2026, and the tooling that did it.

## Engineering standards

Don't make assumptions. Read the real code and data before changing anything, and keep what
already works working, a change must not disturb functionality that already works.

UI labels and descriptions are B1 level: plain, simple sentences, in whichever language the
screen uses. No idioms, no double meanings, nothing a reader has to puzzle over.

Cover the edge cases. Write and review code the way a principal engineer and a product engineer
would, the happy path plus what breaks it, not just what the task literally asked for.

The no-comments and English-only rules for this repository are already their own hard rules
above, not repeated here.

## Session start

Read `.dev/STATUS.md` in full, it is always short, the current snapshot only. Read
`.dev/DECISIONS.md` in full, it is an index, one row per file in `.dev/decisions/`. Read the
`new`/`open`/`deferred` rows in `.dev/OPEN-ITEMS.md`'s index, it is an index too, one row per
file in `.dev/open-items/`. Open a specific decision's or item's own file only when its full
detail is actually needed. On a client branch, read the equivalent files under `.dev/client/`
instead, see **client-branches**. Verify claims against the actual code, do not trust these
files blindly, they can go stale between sessions.

## Decisions

Before making an architectural or product choice that is not obvious from the code, check
`.dev/DECISIONS.md`'s index first (or `.dev/client/DECISIONS.md` on a client branch), it may
already be settled. After making one, write a new file in `.dev/decisions/` (see
`.dev/decisions/README.md` for the shape) and add its row to the index. Never edit an existing
decision file, a changed decision supersedes it with a new one.

## New features (IMPORTANT)

**Every non-trivial feature gets a plan under `.dev/plans/features/`, kept current, not written
once and forgotten.** This replaces this repository's former `docs/<FEATURE_NAME>.md` convention,
which no longer exists on disk — its content was read in full and migrated into `.dev/plans/` on
2026-11-30.

- **Implementing new functionality** (a new screen, a migration, a cross-cutting system like
  roles/access) → write `.dev/plans/features/<feature-name>.md` first: what the spec/briefing asks
  for, the approach, success criteria, and (filled in only after implementation) a `Testing`
  section recording what was actually run to check it and the result. See
  `.dev/plans/features/roles-and-access.md` for the level of concrete detail expected, file paths,
  migration names, function names, enough that a future session can verify it against the code
  without re-deriving it. On a client branch, a client-specific feature's plan goes in
  `.dev/client/plans/features/` instead, see **client-branches**.
- **A user journey that crosses more than one feature** → once it genuinely needs its own
  walkthrough, not by default, write `.dev/plans/workflows/<workflow-name>.md` instead: the exact
  screens and steps in order, linking to each feature's own plan for detail rather than repeating
  it.
- **A recurring need to show a feature or workflow to a client** → `.dev/plans/demos/<demo-name>.md`:
  the scenario, the exact click path, and what to say at each step, not implementation detail.
- **Touching a feature that already has a plan** → update it in the same pass, don't leave it
  stale. If your change alters what's implemented, invalidates a listed gap, or fixes something
  flagged as open, reflect that immediately, a plan that quietly drifts from the code is worse
  than no plan, since a future session will trust it and act on stale information.
- A feature is not done until its plan's `Testing` section is filled in. Do not mark it done in
  `.dev/STATUS.md` without that.
- The audience for these plans is a future Claude Code session picking up the work cold, not
  (only) the human client, write them concrete and verifiable, not just narrative.
- Track it the moment work starts, not after: mark the task `in_progress` (the session's own task
  list, not just `.dev/`) as soon as you begin, not retroactively when it's already done. On
  completion, update every tracking file in the same pass, not "later": the task list, the plan's
  `Testing` section, the item's own file in `.dev/open-items/` (or `.dev/client/open-items/` on a
  client branch), its row moving to the archive index, and `STATUS.md`. A task sitting `pending`
  while you're actively working it, or marked done with the tracking files still stale, is the
  exact drift this whole convention exists to prevent.

See `.dev/plans/README.md` for the full shape of each kind.

## Documentation triggers

A change to a code area with a settled plan and a change to that plan happen in the same pass,
never one now and the other "later", this is the rule above made concrete so it can't be missed:

- Touching `supabase/functions/bank-*` or anything under the bank sync/reconciliation path →
  update `.dev/plans/features/banksapi-implementation-spec.md`.
- Touching `supabase/functions/lexoffice-*` → update `.dev/plans/features/lexoffice-sync.md`.

As this template (or a client branch) grows more distinct subsystems, add their trigger here too.
A change without a matching plan update is incomplete, the same discipline as the rule above,
just made concrete per area instead of left general.

## End of session

Write what changed this session to `.dev/status/YYYY-MM-DD.md` (or `.dev/client/status/` on a
client branch; a second session the same day gets `-2`, `-3`, and so on), then overwrite
`.dev/STATUS.md` with the new current snapshot, it is never appended to. For anything just
finished, confirm its plan file has `Testing` filled in before marking it done. Move the row of
anything resolved in `OPEN-ITEMS.md` to `OPEN-ITEMS-ARCHIVE.md`, the item's own file stays in
`.dev/open-items/`, only the row moves.

## Data layer

- **Never write a table name as a string.** Every table and view is spelled once in
  `src/lib/data/tables.ts`, and `supabase/functions/_shared/tables.ts` is its hand-kept Deno twin
  (an Edge Function cannot import from `src/`). Use `supabase.from(TABLE.documents)`. A name that
  no longer exists then fails to compile instead of 404-ing in production. This covers table names
  used as data and the embedded resources inside select strings too.

- Query/mutation hooks live in `src/lib/data/queries.ts` (React Query → Supabase).
- Domain types: `src/lib/data/types.ts`. Formatting/label maps: `src/lib/data/format.ts`.
- The generated `Database` type covers 7 of 65 tables, not all of them, so most reads and every
  write use an untyped `sb` cast. Keep new mutations consistent with that until the types are
  regenerated. A stale name in it fails the typecheck, so it is worth keeping in step.

## Keep plans and skills current

A change that makes a `.dev/plans/*.md` file or a `.claude/skills/*/SKILL.md` wrong does not wait
for someone to notice later — fix it in the same pass, the same discipline as the New features
rule above.
