# 2026-12-07, ASK, missing company address blocks the referrer credit note

Fabian, 7 Dec 2026 19:42 (see `.dev/client/conversation/2026-12-07-1942-client.md` point 5):
`companies.address_street`/`address_zip`/`address_city` are empty for the real company, and
`create_referrer_credit_note` correctly refuses without them. He has the real values (Kirchhellener
Straße 12, 46236 Bottrop) and asked whether those fields are editable in the company screen -- if
so he will fill them in himself rather than asking us to.

Checked, 7 Dec 2026: yes, editable. `/companies/:id` already has live `Input` fields for
`addressStreet`/`addressZip`/`addressCity` (and country code), wired to a save mutation
(`src/routes/companies/$id.tsx:1172-1187`). Nothing to build -- he can fill them in directly.

Source: .dev/client/conversation/2026-12-07-1942-client.md
Status: answered
