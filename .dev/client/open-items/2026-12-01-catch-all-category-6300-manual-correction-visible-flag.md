# 2026-12-01, ASK, catch-all category 6300, with manual correction and a visible flag

Client's bookkeeper: the catch-all is account 6300 "Sonstige Ausgaben" (lands directly on an
expense account). Two requirements: she must still be able to correct the category by hand
afterwards (confirm this path exists, don't remove it); when nothing matches at all, it still
goes to 6300 but must be visibly flagged, not silent -- she needs to see which documents landed
there for lack of a match.
Resolved 2026-12-02: all three pieces confirmed live. Manual correction already worked and still
does. `apply_assignment_rules()` falls back to the existing "Sonstiges" category (already mapped
to Lexware's 6300-equivalent account) with `cost_category_source = 'catchall'`; the
invoice-detail page shows this with its own amber badge. A toggle next to Archive on the
incoming-invoices list (`src/routes/incoming-invoices/index.tsx`) narrows the list to exactly the
documents where no rule matched, so the bookkeeper can find them without opening each one.
Verified live on the `van_oepen` local test stack, never the client's production project:
confirmed both the zero-match case and, after tagging one fixture row `cost_category_source =
'catchall'` directly in the local database, the one-match case, then reverted the fixture. Built
on `dev` first (commit `9a10613`), merged into `van-oepen` clean, no conflicts. Full detail in
`.dev/client/plans/features/catchall-category-flagged.md`.
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: done
