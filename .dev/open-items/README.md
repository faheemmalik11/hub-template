One file per ask or question, same reason as `decisions/`: git-friendly, no conflicts between two
developers filing different items on the same day, each item's own history with `git log`.

The file stays here forever, even once resolved. What moves is a row: from `OPEN-ITEMS.md`'s
table (not yet resolved) to `OPEN-ITEMS-ARCHIVE.md`'s table (answered or done), the moment its
status changes. Never move or rename the file itself.

File shape, name it `YYYY-MM-DD-short-title.md`:

```
# YYYY-MM-DD, ASK, short title
Source: conversation/<file>
Status: new

<the ask or question itself, and any context>
```

Status is one of: new, planned, answered, done, deferred. `deferred` means known but
deliberately not being worked on yet, add a `Why deferred:` line with the reason and what would
make it relevant again, so it doesn't get mistaken for something still awaiting an answer, and it
stays in the live `OPEN-ITEMS.md` index, not the archive, since it isn't resolved.
