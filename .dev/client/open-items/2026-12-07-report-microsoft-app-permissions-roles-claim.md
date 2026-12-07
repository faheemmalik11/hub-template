# 2026-12-07, ASK, report Microsoft app permissions (roles claim)

Fabian (section E.1): rather than ask Robin a technical question he can't answer, decode the
`roles` claim in the app's own access token and send Fabian the list of application permissions
verbatim, so it's clear what's possible before anyone changes anything. The SharePoint site-
listing item (`2026-12-01-run-sharepoint-site-listing-once-microsoft-credentials-land.md`)
confirmed the credentials are valid and that only a personal OneDrive is reachable, but never
decoded or reported the actual permissions list back to Fabian.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: new
