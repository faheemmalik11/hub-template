# D-007, 2026-11-30, this template's own tracking moves into .dev/

Decision: `.dev/STATUS.md`, `.dev/DECISIONS.md`, `.dev/OPEN-ITEMS.md` replace `planning/`'s
numbered design files and `docs/`'s feature files as the template's own standing state, and
`.dev/CLIENT-POINTERS.md` replaces `planning/client-communication-log.md`. A client branch's own
tracking lives separately, under `.dev/client/` in that branch's worktree, a path this branch
never creates, specifically so merging `dev` into a client branch never collides with that
client's own status/decisions/open-items.
Why: this is a cross-project baseline (built in `/home/faheemmalik/projects/claude-guide`) meant
to apply the same way to every repo, not a one-off here. The `.dev/client/` split exists because
client branches merge `dev` in locally and often — a shared path for both the template's own
tracking and a client's own tracking would collide on every merge, mixing concerns.
Supersedes: nothing directly, but retires `planning/`'s numbered files and `docs/`'s role as the
active mechanism; both stay on disk until a human deletes them.
Source: decided in conversation with Faheem, 2026-11-30.
