One file per decision. Git-friendly, no merge conflicts between two developers deciding
different things at the same time, and `git log` on one file is that decision's own history.

Never edit a file once written. A decision that changes gets a new file that supersedes the old
one; the old file's content stays exactly as it was made, since that is what was actually true
at the time.

`DECISIONS.md`, one level up, is the index: ID, title, status, date, area, one row per file,
linking to it. The index is derived from these files, not the other way round. If it ever drifts,
rebuild it by reading every file here, don't hand-reconcile a stale row.

File shape, name it `D-NNN-short-title.md`:

```
# D-NNN, YYYY-MM-DD, short decision title

Decision: what was chosen.
Why: the reason, including what was ruled out and why.
Supersedes: D-XXX, only if this replaces one.
```

`D-001` upward, assigned once from the highest ID already in the index, never reused even once
superseded.
