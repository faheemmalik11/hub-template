---
name: session-start
description: Read this project's current state before starting work. Use at the beginning of a new session, or when asked what is implemented, what is open, or to check status.
---

This repo's tracking root is `.dev/client/` if that folder exists in this checkout, otherwise
`.dev/`. A client branch/worktree in a shared template repo has its own `.dev/client/`; a normal
single-repo project just has `.dev/`. Use whichever exists for every path below.

Read `<root>/STATUS.md` in full.

Read `<root>/DECISIONS.md` in full, so an earlier decision does not get re-litigated or
contradicted.

Read `<root>/OPEN-ITEMS.md` and note the entries with status `new`, `open`, `planned`, or
`deferred` — all four stay in this index rather than the archive, per `<root>/open-items/README.md`.

For any claim in `STATUS.md` or any entry in `OPEN-ITEMS.md` that matters to the current task,
verify it against the actual code rather than trusting the file. Both can go stale between
sessions — an item left `new`/`open` after the work it describes was already built is exactly as
misleading as a stale `STATUS.md` line, and is just as likely: check before reporting something
as still outstanding.

Report back in a short list: what is implemented, what is in progress, what is still open from
the client. No extra explanation.
