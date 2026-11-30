---
name: save-client-message
description: Save a client message that was just pasted into the chat. Use whenever the user says save this, save it, or save this message, right after pasting text, a file, or a link from a client.
---

This repo's tracking root is `.dev/client/` if that folder exists in this checkout, otherwise
`.dev/`. A client branch/worktree in a shared template repo has its own `.dev/client/`; a normal
single-repo project just has `.dev/`. Use whichever exists for every path below.

Take the message just pasted into the chat, not anything from before it.

Write it to `<root>/conversation/YYYY-MM-DD-HHMM-client.md` using the current date and time.

If a file was attached (PDF, image, Word doc), save it next to that file as
`<root>/conversation/YYYY-MM-DD-HHMM-client-<name>.<ext>`.

If a link to a living doc was shared instead (Google Doc, Figma, Notion), do not copy its
content. Record only the link and the date in the conversation file, since the content can
change after it is shared.

If the message or doc describes a new feature, the plan for it goes in
`<root>/plans/<feature>.md`, written by Claude and referencing the client's doc or message as the
source, not a raw copy of it.

Then check the message for any feature ask or open question. For each one found, add an entry to
`<root>/OPEN-ITEMS.md` using its existing entry shape, with status `new` for an ask and `open` for
a question. Do not add an entry that already exists.

Report only the filename saved and the entries added, or that there were no asks or questions.
No extra summary of the message.
