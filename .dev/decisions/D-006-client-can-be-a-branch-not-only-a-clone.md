# D-006, 2026-11-06, a client can be a branch of this repository, not only a clone

Decision: a new client (or an existing one being brought in) may be a long-lived branch of this
repository, in its own worktree, instead of a separate cloned repository. The clone model is not
retired.
Why: a cloned client's repository drifts from the template silently; a fix made in one place never
reaches the other unless carried over by hand. A branch does not drift silently — `git merge`
either brings a change over cleanly or stops and asks a person to look. Van Oepen's own
commission/bonus/CRM-sync feature set, built in a separate cloned repo and ported in by hand, is
what motivated building the branch model so that port (and the next one) is a merge, not a manual
re-implementation.
Source: .dev/history/template-setup/hub-template.md, planning/client-communication-log.md
