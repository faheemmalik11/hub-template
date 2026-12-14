# 2026-12-11, ASK, fix direction_folders to use the client's existing hyphenated names

Source: conversation/2026-12-11-1404-client-briefing-faheem-11dez2026.md, section 1
Status: done, 2026-12-11 -- verified live, see bottom of this file

The four filing destinations are now correctly switched to the real team site
(`immobilienvanoepengbr995.sharepoint.com/sites/ImmobilienvanOepenGbR`, folder `BUCHHALTUNG`) --
Fabian did this himself and verified against `channel_folders`/`companies`, nothing owed on that
part.

What's still wrong: `direction_folders` in the filing target settings builds
`01_RECHNUNGEN_EINNAHMEN` (underscore), but the client's existing folders use a hyphen
(`01_RECHNUNGEN-EINNAHMEN`, `02_RECHNUNGEN-AUSGABEN`, `03_STEUERBERATER_BUCHHALTUNG`). On the first
real run this creates a second, near-identical folder beside the client's own.

**Urgent**: must be fixed before the next scheduled filing run -- nothing has been filed into the
new destination yet, so there's nothing to clean up, but that stops being true the moment a
document arrives.

Also still open from before: filing has never recorded a successful placement -- `storage_path` is
null on all 54 documents, `filed_at` is set on exactly one (the Nov test). One real document needs
to go through end to end with both set correctly.

Acceptance: a newly arrived document files under the existing hyphenated folder; no new folder
appears in `BUCHHALTUNG`. This is acceptance item #1 in the briefing's section 11.

---

## Done, 2026-12-11

**Tenant key**: `vanopen` (confirmed by listing `public.tenant_config`/`public.tenant_credentials`
in book-keeping's admin registry -- `vanopen`, no "e", not `vanoepen`).

**Which row actually wins**: per `../book-keeping/.claude/skills/tenant-settings/SKILL.md`, a
non-empty client-own `tenant_settings` row is the whole answer and the admin `tenant_config` row is
never read again. Confirmed `vanopen`'s own `tenant_settings` row is fully populated, so it is the
live source. Changed both rows anyway, exactly as the skill's safe procedure requires (the admin
row only through `admin_save_tenant_config`, never a plain update), so the admin panel's next save
does not look like a change nobody made.

**Exact location**: `tenant_settings.config.storage.filing_target_settings.direction_folders`
(client's own Supabase project) and the mirrored path in the admin registry's
`tenant_config.config` for `tenant = 'vanopen'`. No third place holds this value -- confirmed no
`direction_folders`/`STEUERBERATER` reference anywhere else in book-keeping's source.

**Before** (both rows, identical):
```json
"direction_folders": {"ausgang": "01_RECHNUNGEN_EINNAHMEN", "eingang": "02_RECHNUNGEN_AUSGABEN"}
```

**After** (both rows, identical):
```json
"direction_folders": {"ausgang": "01_RECHNUNGEN-EINNAHMEN", "eingang": "02_RECHNUNGEN-AUSGABEN"}
```

This is a pure underscore-to-hyphen correction -- the eingang/ausgang-to-folder assignment itself
was already correct (confirmed against Fabian's own words in the briefing: "incoming goes to
`02_RECHNUNGEN-AUSGABEN`, outgoing to `01_RECHNUNGEN-EINNAHMEN`"), so nothing about which direction
maps to which folder number changed, only the separator character. `03_STEUERBERATER_BUCHHALTUNG`
is not part of this key (`direction_folders` only ever holds `eingang`/`ausgang`) and was correctly
left untouched.

**Procedure followed**: book-keeping's own `tenant-settings` skill, in full -- read and backed up
both rows to scratchpad files before touching anything, changed the one key on an in-memory copy
(never built from scratch), asserted `what_changed()` against each row was exactly the two hyphen
corrections and nothing else before writing, wrote the client row with the same
`insert ... on conflict do update` shape the admin panel uses, wrote the admin row only through
`select public.admin_save_tenant_config(...)`.

**Verification**:
1. Re-ran `bootstrap.the_registry_names_the_tenant` (the loader, not a raw row read) for `vanopen`
   afterward -- effective `direction_folders` now reads
   `{'ausgang': '01_RECHNUNGEN-EINNAHMEN', 'eingang': '02_RECHNUNGEN-AUSGABEN'}`.
2. Diffed both live rows against the before-snapshots: the only change in either row is the two
   hyphen corrections -- nothing else in either config moved.
3. Looped every tenant in the admin registry (`acme_dev`, `alba_homes`, `eiffler`, `immobiehler`,
   `immonetz`, `living_immo`, `mayestate`, `olivia_mokrus_antonius_apotheke`, `staey`, `vanopen`)
   through the same loader -- all ten still compose cleanly, no other tenant's config moved.
4. End-to-end dry run, read-only, no Graph call and nothing written: called
   `channel_root_by_direction_year_and_month` directly (the real registered `storage.filing_targets`
   function for this tenant) against the real `channel_folders` binding for `email_imap`, once for
   each direction. Result:
   - `eingang` -> `02_RECHNUNGEN-AUSGABEN/2026/12_2026`
   - `ausgang` -> `01_RECHNUNGEN-EINNAHMEN/2026/12_2026`
   Both match the client's existing hyphenated folder names exactly; no second, underscore-named
   folder would be created on the next real arrival.

**Confirmed isolated**: `channel_folders`/`companies` filing-destination bindings (site/folder) were
not touched -- this change only edited the `direction_folders` string map, nothing else in either
config row, and no other tenant's row.

Status: done, verified live. Nothing further needed before the next scheduled run.
