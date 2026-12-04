# 2026-12-03, ASK, build the filing end to end (SharePoint folder structure)

Fabian (section D), the top priority on his own ordered list (section K #1): root folder
`Immobilien van Oepen_ADMIN_BUCHHALTUNG`, two branches by document direction
(`01_RECHNUNGEN_EINNAHMEN`/`02_RECHNUNGEN_AUSGABEN`), year then `MM_YYYY` month folders below
each, missing folders created automatically. Filing date is the document date, never the payment
or processing date. Direction derived from the document type, never from who created it (the
referrer credit note is the one exception: incoming despite the Hub creating it).

Investigated 2026-12-03: the year/month folder-building mechanism already exists in book-keeping
(`channel_root_by_year_and_month` in `adapters/outbound/filing_targets.py`), already matches the
`MM_YYYY` shape, and the admin-ui already has a complete "file a copy into Microsoft 365" flow
with its own filing-only credentials, tested live and working. What's missing: a 4th folder level
for the direction branch (today's mechanism only does root -> year -> month), the
direction-from-document-type logic (nothing derives this today; the AI's own `richtung` field is
unreliable -- caught it misfiring on 5 real documents during this same session), and the actual
SharePoint site/folder, which is blocked -- see the "run the SharePoint site listing" entry,
confirmed today as reaching only a personal OneDrive, no site.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: open
Note: blocked on the SharePoint site/grant, see the "run the SharePoint site listing" item.
