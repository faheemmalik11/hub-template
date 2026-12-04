# 2026-12-03, ASK, GetMyInvoices API key and vault wiring

Fabian (section G): the 1Password login for GetMyInvoices (user info@immobilien-vanoepen.de)
already works. Generate the API key inside GetMyInvoices directly (not asked of the client, none
exists yet), wire the integration from there, then tell Fabian when the key exists so he can
store it in the vault the same way as the Lexware key, rather than leaving it in a config file.
Resolved 2026-12-03: the key was generated with full access (the existing key only had "Desktop
App" permission). Adding the source then failed "Test connection" with "Invalid user agent" --
GetMyInvoices now refuses any request whose User-Agent does not name the calling account
(format G-{number}, shown on the account's own API & MCP Access page). This was a real bug in
book-keeping itself, affecting every tenant using this provider, not something specific to van
Oepen: the GetMyInvoices adapter (`src/adapters/inbound/getmyinvoices/client.py`) never set a
User-Agent at all, and the admin panel's own separate "Test connection" probe
(`admin-ui/src/lib/server/source-probe.ts`) had the identical gap, as its own independent HTTP
call. Fixed both: added `GETMYINVOICES_ACCOUNT_ID` as a required credential alongside the API key
(`manifest.py`), read and sent in the `User-Agent` header by both the real adapter and the admin
panel's probe. 4 new tests added, full `make check` clean (4269 passed), nothing else disturbed.
Committed and pushed to book-keeping's `dev` (`a44c964`), deployed by the client's own side.
Source added for van Oepen, "Test connection" passed, source saved.
Source: .dev/client/conversation/2026-12-03-1053-client-van-Oepen-03.12.2026.rtf
Status: done
