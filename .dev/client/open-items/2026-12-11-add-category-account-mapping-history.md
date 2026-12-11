# 2026-12-11, ASK, add change history to category_account_mapping, plus two mapping changes now

Source: conversation/2026-12-11-1404-client-briefing-faheem-11dez2026.md, section 8
Status: done, 2026-12-11

`category_account_mapping` already carries `note`/`confirmed_at`/`confirmed_by` (all 10 rows
currently unconfirmed), but a change to the account itself leaves no trace -- `change_history`
already covers role permissions, channel folders, invoice settings, channels and users, but not
this table. Matters because accounts are set provisionally and confirmed later; when one changes,
need to say which documents already went out on the old account. Derivable from what already
exists: documents carry `category_id` and the timestamp they received a Lexware id.

Build: wire `category_account_mapping` into `change_history` (same pattern as the other tables
already using it), and expose a readable list -- for a given mapping change, the documents/outgoing
invoices transferred under the previous account.

**Two mapping changes to make now** (separate from, and in addition to, the re-audit already tracked
in `.dev/client/plans/features/category-account-mapping-reaudit.md` -- that plan's own SOFTWARE/
VEHICLES/STAFF/PROPERTY findings are unaffected by this):

- `COMMISSION_SELLER` and `COMMISSION_BUYER` move from 4560 to **4569, Provisionsumsätze 19%**. 4560
  is reserved for a different flow -- commission the client receives as a referrer themselves,
  booked as an incoming document without VAT. Leave `confirmed_at` empty, record the reason in
  `note`.
- The referrer bonus currently has no category at all. Add one, map to **5900, Fremdleistungen**.
  5900 is already mapped to PROPERTY -- without its own category, cost analysis cannot separate a
  photographer's invoice from a referrer payout.

Note: this directly affects the open category-account-mapping re-audit and its COMMISSION_BUYER/
SELLER row (previously "already Fabian's own open question with the bookkeeper, 4560 vs 4400" --
that question is now answered differently, as 4569, not 4560 or 4400. Update
`plans/features/category-account-mapping-reaudit.md`'s COMMISSION_BUYER/SELLER row accordingly
when this is built.

Acceptance: changing a mapping writes a history entry, and the list of affected documents can be
produced from it. Acceptance item #9 in section 11.

## 2026-12-11, DONE

Built on `dev` (code) and applied live to van Oepen (data). Full detail:
`.dev/client/plans/features/category-account-mapping-history.md`.

**COMMISSION_SELLER** (`5e586b29-1f45-42d7-9a3c-b67cf852837b`) and **COMMISSION_BUYER**
(`ca9b5e20-5d4c-4a35-8cfa-b58170d14c5e`), before → after:
- `account_number`: `4560` → `4569`
- `account_name`: `Provisionsumsätze` → `Provisionsumsätze 19%`
- `note`: `"Lexware has one commission-revenue account, not split by buyer/seller."` → `"4560 ist
  für Provisionen reserviert, die der Mandant selbst als Vermittler erhält, buchhalterisch als
  Eingangsbeleg ohne USt. Verkäufer- und Käuferprovision gehören auf 4569."`
- `confirmed_at`/`confirmed_by`: unchanged, both still null (provisional).
- A `change_history` row was written for each (`type: account_mapping_changed`, `text: "Konto
  geändert von 4560 auf 4569"`).

**Referrer bonus**: no category existed for it at all (checked live, by code/name/name_en, across
all 10 categories). Created `REFERRER_BONUS` / "Tippgeber-Bonus"
(`72d76403-a036-401d-b257-3f561dfb04b6`, `direction: incoming`) and mapped it to **5900,
Fremdleistungen** (`af51d1f4-fabd-407d-9b49-f7508eb9bea5`), alongside the existing `PROPERTY` →
5900 row -- the unique index is keyed on `(company_id, category_id, direction)`, not account
number, confirmed before relying on it. Left unconfirmed.

Investigated whether creating the category needs more wiring to take effect: no. No assignment
rule and no Lexware push path hardcodes a different category for this, so nothing else needed to
change (detail in the plan file).

Separate finding, not fixed: `outgoing_invoices` has no `category_id` column at all, so the
"affected documents" list this item asked for only works for `incoming`-direction mappings
(ordinary documents). For `outgoing`-direction mappings like the two COMMISSION_* rows above, the
screen says so rather than showing a misleading empty list.
