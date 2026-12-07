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

Built since, 7 Dec 2026, checked against the real code and the live database, not assumed:
- Book-keeping's half (the 4th direction-branch folder level, direction-from-document-type logic)
  built, tested (`make check` 4343 passed), deployed to production
  (`book-keeping@98a4b74`). Still only covers documents arriving through book-keeping's own
  channels -- the Hub's own commission-invoice creation never touches book-keeping, so
  `01_RECHNUNGEN_EINNAHMEN` will not fill with freshly-created commission invoices without a
  second path in hub-template itself. Not built.
- Hub's own half: a company-level site + folder picker, ported from a working reference in a
  sibling client's repo (`mayestate2`, `src/components/postfach/filing-target-picker.tsx`) rather
  than invented -- a SharePoint site Combobox, then a folder FolderTreePicker inside that site's
  document library, storing `companies.outgoing_invoice_filing_site_id`/`_binding`/`_path`
  (confirmed live on the database: all three columns exist, all null for van Oepen's one real
  company). Gated behind `outgoing_invoices.sharepoint_filing` (confirmed live: `enabled: true`)
  -- the view-mode row and the edit-mode picker both check this permission now, after a real gap
  was found and fixed where they rendered for every client regardless of the flag. Tested live in
  the browser: the dashboard warning, the view-mode row, and the edit-mode picker all render
  correctly; the SharePoint site list fails with a plain-language message ("access is usually not
  set up yet, an administrator needs to grant it") rather than crashing, since the app still lacks
  the Microsoft permission -- expected, not a new bug, see the "run the SharePoint site listing"
  item. Merged into `van-oepen`, pushed to origin and to the client's own deployed repo
  (`vanopen@9518200`).
- Not possible yet, blocked on Microsoft, not on anything left to build here: actually picking a
  real site and folder, since `/sites?search=*` still returns `403` for this app.
Status: open
Note: Hub-side picker is built, merged and deployed; still blocked end to end on the SharePoint
site/grant (see the "run the SharePoint site listing" item), and on building a second filing path
for the Hub's own commission invoices, which book-keeping's half cannot reach.
