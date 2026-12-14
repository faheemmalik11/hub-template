# 2026-12-01, ASK, run the SharePoint site listing once Microsoft credentials land

Robin created the app registration; the three credential values are coming via 1Password (not
Slack). Fabian's follow-up removes the earlier "folder path" blocker: no path is needed from
Robin at all -- `listSharePointSites()`/`listSharePointFolders()`
(`src/lib/graph/drive-folders.server.ts`) list folders by id, not a typed path. Once the
credentials are in the vault, run the site listing and send Fabian the result; Robin picks from
that list. Two things to watch, per Fabian: the picker skips personal OneDrive
(`site.webUrl?.includes("/personal/")`), so if the client actually means Robin's personal
OneDrive rather than a SharePoint site, the list comes back empty and needs a conversation, not a
fix; and the app is registered `Sites.Selected`, so an empty or very short list may mean sites
haven't been granted to the app yet, not a problem with the app itself.

Run 2026-12-03, live in book-keeping's own admin-ui (tenants/vanopen/sources/email_imap, not the
Hub's own unrelated/legacy folder picker -- that one is hardcoded to Dropbox and not the real
mechanism). Credentials are valid: "Microsoft accepted the app." But the only folder reachable is
"Attachments" inside buchhaltung@immobilien-vanoepen.de's own PERSONAL OneDrive -- no SharePoint
site is listed at all.

Re-run 2026-12-07, directly against Microsoft Graph with the real stored credentials
(`FILING_GRAPH_TENANT_ID`/`_CLIENT_ID`/`_CLIENT_SECRET` under `public.credentials`,
`channel_key = 'email_imap'`), decoding the token and calling `/sites?search=*` exactly as
`listSharePointSites()` does -- this corrects the diagnosis Fabian asked for in §E.1/§E.2 of his
2026-12-03 message. The app's `roles` claim is exactly `Mail.ReadWrite` and `Files.ReadWrite.All`
-- **no `Sites.*` permission is present at all**, not `Sites.Selected`, not anything else. Calling
`/sites?search=*` with this token returns `403 accessDenied` outright, not an empty list. That is
why only the personal OneDrive is reachable: `Files.ReadWrite.All` already covers
`/users/{id}/drive` (OneDrive, no Sites permission needed), but site discovery/search is gated on a
Sites permission the app registration simply does not have yet.

This changes what to ask Robin for. The earlier assumption ("Sites.Selected is registered, a
specific site just hasn't been granted to it yet") is wrong -- there is no Sites.Selected, or any
other Sites permission, on the app registration at all. Nothing can be granted to the app via
`Sites.Selected` until that permission is first added to the app registration (Entra admin centre
> App registrations > API permissions) and admin-consented. Once a Sites permission exists on the
app -- `Sites.Selected` keeps it scoped to only the folder Robin grants, matching what Fabian
originally wanted -- the actual site/drive/folder grant can follow the same way as before.
Source: .dev/client/conversation/2026-12-01-1209-client.md,
.dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf

Correction, 7 Dec 2026, later the same day. The "Re-run 2026-12-07" finding above is wrong --
decoded the live token again, directly, with the current stored credentials (renamed
`GRAPH_TENANT_ID`/`_CLIENT_ID`/`_CLIENT_SECRET`, same underlying app as before): the `roles` claim
is `["Sites.Selected","Mail.ReadWrite","Files.ReadWrite.All"]`. `Sites.Selected` IS present.
`GET /sites/root` returns `200` with real data for `immobilienvanoepengbr995.sharepoint.com`
("Kommunikationswebsite"). Created and deleted a real test folder in its "Dokumente" drive (`201`
then `204`) -- write access confirmed too. `/sites?search=*` still correctly 403s, but that is
Sites.Selected behaving as designed (it never supports search, by anyone's grant), not evidence of
a missing permission -- the earlier re-run drew the wrong conclusion from that one call alone.
Likely cause of the wrong diagnosis: nobody had tried a direct, already-known address
(`/sites/root` or `/sites/{hostname}`) before concluding the permission was absent.

What this actually means: Robin has already granted the app Sites.Selected and shared the
tenant's one SharePoint site with it, read and write. Verified live through the real company-edit
UI the same day: typing `immobilienvanoepengbr995.sharepoint.com` (or using the picker's
auto-detect, which now tries `root` automatically) connects, lists the real "Dokumente" drive, and
a created multi-level nested test folder tree rendered correctly in the folder picker (then
deleted, nothing left behind).

Status: done -- site access is confirmed working end to end, nothing further needed from Robin for
the one site this tenant has. Separately decided (same day) to move the app to the broader
`Sites.ReadWrite.All` permission later, so a second distinct SharePoint site, if one is ever
needed, does not require Robin to repeat a manual per-site share -- that is tracked as its own
follow-up, not a blocker on this item.
