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
haven't been granted to the app yet, not a bug.

Run 2026-12-03, live in book-keeping's own admin-ui (tenants/vanopen/sources/email_imap, not the
Hub's own unrelated/legacy folder picker -- that one is hardcoded to Dropbox and not the real
mechanism). Credentials are valid: "Microsoft accepted the app." But the only folder reachable is
"Attachments" inside buchhaltung@immobilien-vanoepen.de's own PERSONAL OneDrive -- no SharePoint
site is listed at all. Both of Fabian's flagged risks are real at once: it's a personal OneDrive,
and no site has been granted to the app yet either way. Per his own instruction, this is the one
case to stop and wait on, not work around: the folder needs to move into a real SharePoint team
library, and the app needs to be granted access to it, both on his/Robin's side.
Source: .dev/client/conversation/2026-12-01-1209-client.md,
.dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: open
Note: waiting on Fabian/Robin to move the folder into a SharePoint site and grant access.
