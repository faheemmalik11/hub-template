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

Read `<root>/OPEN-ITEMS.md` and note only the entries with status `new` or `open`.

For any claim in `STATUS.md` that matters to the current task, verify it against the actual code
or tests rather than trusting the file. The file can go stale between sessions.

Report back in a short list: what is implemented, what is in progress, what is still open from
the client. No extra explanation.
