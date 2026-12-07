# D-011, 2026-12-04, Refuse a missing VAT rate instead of defaulting it

Decision: when an incoming document has no VAT rate extracted at all, the Lexware push
(`supabase/functions/lexoffice-document-push/index.ts`) now refuses to push it and asks a human to
read the rate off the document, instead of silently substituting the tenant's configured default
rate.
Why: the client's bookkeeper corrected Fabian's earlier 25 Nov guidance ("treat 19% as default")
-- the same account/category can legitimately carry different rates (her example: Bewirtung at 19%
or 7%), so a rate can never be safely guessed from context. Checked every stage before concluding
this was the actual gap: extraction (`book-keeping`'s `config/prompts/invoice_fields.txt`) already
reads the rate per document and already handles a mixed-rate invoice explicitly; the rules engine
only validates the extracted rate, never derives one; the Lexware push already refuses a rate the
category can't carry, confirmed live against a real Lexware 406. The only place a guess still
reached Lexware was `taxRatePercent: doc.vat_rate ?? tax.defaultVatRate` for a document with no
rate at all (missing, not wrong) -- that document was still pushed, marked "unchecked" rather than
"open" in Lexware, but with a plausible-looking default rate that could be accepted there without
anyone noticing it was never actually read off the document.
Built on `dev` (`ea44c3b`, "Lexware push: refuse a missing VAT rate instead of defaulting it"), a
new `refuseMissingVatRate` check using the same throw-with-a-plain-message pattern as the existing
`refuseAmountsLexwareCannotBook`/`refuseVatRateTheCategoryCannotCarry` checks in that file. Not
client-specific -- any client with this Lexware push would hit the same gap -- so it belongs on
`dev`, merged into this branch afterward, not built only here.
Source: .dev/client/open-items/2026-12-01-read-tax-rate-from-document-never-derive-from-category.md
