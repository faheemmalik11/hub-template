# 2026-12-07, ASK, report Microsoft app permissions (roles claim)

Fabian (section E.1): rather than ask Robin a technical question he can't answer, decode the
`roles` claim in the app's own access token and send Fabian the list of application permissions
verbatim, so it's clear what's possible before anyone changes anything. The SharePoint site-
listing item (`2026-12-01-run-sharepoint-site-listing-once-microsoft-credentials-land.md`)
confirmed the credentials are valid and that only a personal OneDrive is reachable, but never
decoded or reported the actual permissions list back to Fabian.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: done

Decoded and reported, 7 Dec 2026, independently confirmed twice (once against the stored
production credential, once against the `.env` copy, same result both times): the `roles` claim
is exactly `Mail.ReadWrite` and `Files.ReadWrite.All` -- no `Sites.*` permission at all.

**This line was wrong by later the same day and should not be trusted** -- see the sibling file's
own "Correction, 7 Dec 2026, later the same day" entry: a direct re-decode found `Sites.Selected`
IS present (`["Sites.Selected","Mail.ReadWrite","Files.ReadWrite.All"]`), confirmed working
end to end (`GET /sites/root` 200, a real folder created and deleted). The "no Sites.* at all"
finding above came from one earlier re-run that drew the wrong conclusion from a single `403` on
`/sites?search=*`, which is `Sites.Selected` behaving as designed, not a missing permission.

Fabian's own Azure screenshot, 7 Dec 2026 19:42 (see
`.dev/client/conversation/2026-12-07-1942-client.md` point 6), is the authoritative current list,
four permissions granted: `Files.ReadWrite.All`, `Mail.ReadWrite`, `Sites.Selected`, `User.Read`
(a delegated leftover). `Mail.Send` is confirmed still missing, matching `DATEV_HANDOVER.md`.
He also traced which Graph calls the app actually makes (`/sites?search=*` for the picker,
`/sites/{id}/drives` and folders beneath, `mailFolders` read-only, `sendMail`) and concluded
`Files.ReadWrite.All` is the only broad grant actually load-bearing right now, because
`Sites.Selected` alone cannot enumerate sites for the picker (a Graph limitation, not a bug).
Required rollback order, his own words: pick the filing folder first while `Files.ReadWrite.All`
is still granted, then remove it, then confirm filing still works on `Sites.Selected` alone
against the stored folder id -- removing it before the folder is picked empties the picker.

His own open question back to us, same message: does ingestion write to the mailbox (mark read,
move messages)? Checked directly in `book-keeping`, 7 Dec 2026: no. `mark_read()` is defined on
the Graph mail client but never called anywhere in the codebase; `MailChannel.on_outcome` (the
hook where a mark-read/move would happen) is a deliberate no-op, documented as such in its own
docstring. Same for the separate DATEV-bounce mailbox reader -- read-only too. `Mail.ReadWrite`
is safe to remove whenever the client wants to.

Full finding on the SharePoint site access itself, including what this means for the grant Robin
should actually be asked for, is in
`2026-12-01-run-sharepoint-site-listing-once-microsoft-credentials-land.md` (status: done, access
confirmed working for the one site this tenant has).
