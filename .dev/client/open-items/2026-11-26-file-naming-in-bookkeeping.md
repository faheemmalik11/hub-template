# 2026-11-26/2026-12-01, ASK, file naming in bookkeeping

Fabian, 26 Nov/30 Nov (repeated three times): "File naming in bookkeeping: This is the last
technical item before go-live." Root cause, found 3 Dec: a pure tenant-config mismatch, not
missing code. Van Oepen's Hub `filename_settings` screen already said `code_and_amount` with
real settings; book-keeping's own pipeline config for this tenant said `naming="date_type_issuer"`
and `naming_settings_from_hub=false`, so it built a different name under a different convention
entirely and never read the Hub's own row. Confirmed via the `tenant-settings` skill's loader
that van Oepen's `tenant_settings` row (their own database) is the real effective source, not
book-keeping's admin registry alone -- the fix had to land there, not just in `tenant_config`.
Fixed in both rows (`tenant_settings` on van Oepen's own database, and the admin registry's
`tenant_config` via `admin_save_tenant_config`, never a plain update): `storage.naming` ->
`"code_and_amount"`, `storage.naming_settings_from_hub` -> `true`. Full book-keeping test suite
passed first. Verified read-only against 3 real stored documents' own facts -- computed names
match the client's real settings exactly, including dropping a missing company/property slot
rather than writing a placeholder. Every document stored from now on gets the right name.
Explicitly NOT done, and not to be built without asking Fabian first: renaming documents already
stored under the old name -- no such mechanism exists today, and it would need a decision on
what happens to anything already referencing the old name (a sent link, a copy already pushed to
Lexware). Full detail: `book-keeping/.dev/plans/features/vanopen-filename-convention-sync.md`.
Source: .dev/client/conversation/2026-11-26-client/files/message-fabian-to-faheem-26nov2026.md,
.dev/client/conversation/2026-12-01-1205-client.md
Status: done
Note: done, except the already-stored-documents rename question, which stays open for Fabian
(see the "rename already-stored documents" item in OPEN-ITEMS.md).
