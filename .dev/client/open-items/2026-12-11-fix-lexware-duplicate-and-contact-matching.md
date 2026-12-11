# 2026-12-11, ASK, fix the Lexware duplicate check and supplier-contact matching -- four real causes

Source: conversation/2026-12-11-1404-client-briefing-faheem-11dez2026.md, section 4
Status: new

Confirmed broken in practice, not just in theory: the only document the Hub had ever transferred
before today (tax firm invoice #21686) exists twice in the client's live Lexware -- once entered by
the bookkeeper, once pushed by the Hub, and the duplicate check did not catch it. Four independent
causes, each sufficient on its own:

1. **Duplicate search is scoped to one contact.** It filters by `contactId`; the bookkeeper's
   voucher sits under contact `Kmag`, the Hub created a separate
   `KMAG Krusche Mohr Ahrens Färber Partnerschaftsgesellschaft mbB` contact, so the search never
   looks where the other voucher actually is.
2. **`overdue` status is never queried.** Current search covers
   `open, paid, paidoff, voided, unchecked`; Lexware only allows `overdue` queried alone (combining
   returns 400). Any overdue voucher is invisible to the check -- today's test document was 10 days
   overdue on arrival, and the live `overdue` bucket holds 54 vouchers, the normal case for a
   December cut-off, not an edge case.
3. **Voucher numbers compared as exact strings.** Two Canva documents have a stray space in the Hub
   (`04888 -44190893`) vs none in Lexware (`04888-44190893`) -- normalise whitespace/case before
   comparing.
4. **Contact model doesn't match the bookkeeper's convention.** She books every marketplace purchase
   (Amazon, K+K Hygiene Produkte, QUANZHOUSHITIANSICHUANMEI CO., LTD., ...) onto one collective
   `Amazon` contact; the Hub holds four separate Amazon suppliers and would create a new contact per
   marketplace seller. Needs a general rule (one collective contact per marketplace platform), not a
   one-off fix -- Fabian expects this to recur for every client with a bookkeeper working this way.

Also: the contact lookup takes the first search result without verifying it's an exact match --
require an exact match or create a new contact rather than silently attach to the wrong one.

Acceptance: a marketplace invoice attaches to the collective contact, not a new one (#4 in section
11); a document that already exists in Lexware as an overdue voucher produces no second voucher
(#5 in section 11).
