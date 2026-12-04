One file per session or day, the full history that `STATUS.md` no longer carries once it's no
longer current. Git-friendly for the same reason as `decisions/` and `open-items/`: each session
writes its own file, two developers working the same day never collide.

File shape, name it `YYYY-MM-DD.md`, or `YYYY-MM-DD-2.md` for a second session the same day:

```
# Status, YYYY-MM-DD

What changed this session, in the same shape STATUS.md's sections already use.
```

At the end of a session: write what changed here, then overwrite `STATUS.md` with the new
current snapshot. `STATUS.md` is never appended to, it always reflects right now.
