# 2026-12-01, ASK, read the tax rate from the document, never derive it from the category

Client's bookkeeper corrects Fabian's 25 Nov guidance (the "treat 19% as default" note is now
superseded): the tax rate depends on the supplier/service, not the category or account -- the
same account can carry 19% or 7% (her example: Bewirtung). Read the rate off the document itself;
when Lexware rejects the combination, surface the rejection rather than guessing a rate.
Source: .dev/client/conversation/2026-12-01-1205-client.md
Status: done

Resolved 2026-12-04: checked every stage of the pipeline rather than assuming where a
category-derived rate might live. Extraction (`book-keeping`'s `config/prompts/invoice_fields.txt`)
already reads `ust_satz` per document and explicitly handles a mixed-rate invoice (its own worked
example is Bewirtung at 19% and 7%, matching the bookkeeper's). The rules engine
(`core/rules/packs/german_invoice/validation.py`, `core/rules/steps/vat_rate.py`) only validates the
extracted rate against the tenant's active set, never derives one. The Hub's Lexware push
(`supabase/functions/lexoffice-document-push/index.ts`) already refuses a rate the category can't
carry, confirmed live against a real Lexware 406. The one real gap: when a document's rate was
missing entirely (not wrong, just unextracted), the push silently substituted the tenant's default
rate instead of refusing — this is what Fabian's superseded 25 Nov "treat 19% as default" guidance
was actually covering for. Fixed on `dev` (`ea44c3b`, "Lexware push: refuse a missing VAT rate
instead of defaulting it") — a new `refuseMissingVatRate` check, same pattern as the existing
refuse-checks, stops the push and asks a human to read the rate off the document instead. See
D-011. Not yet merged into this branch — will land with the next `git merge dev` pass.
