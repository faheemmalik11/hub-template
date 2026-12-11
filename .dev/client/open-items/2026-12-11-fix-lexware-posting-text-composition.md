# 2026-12-11, ASK, fix the Lexware posting text -- composition, German payment method, no default

Source: conversation/2026-12-11-1404-client-briefing-faheem-11dez2026.md, section 2
Status: new

First real Lexware transfer today (fino data services, 46,41 EUR) landed with the number, date,
due date, amount, category and PDF all correct, but the posting text is wrong:
`fino data services GmbH — DIRECTDEBIT · fino data services GmbH` -- a raw system token
(`DIRECTDEBIT`) and the supplier name duplicated.

Two faults, three fixes asked for:

1. **Raw payment-method tokens leak into the posting text.** Stored values are inconsistent today
   (`Bezahlt`, `DIRECTDEBIT`, `Überweisung` all appear) -- normalise to a fixed set, rendered in
   German (`Lastschrift`, not `DIRECTDEBIT`).
2. **The content-picking fallback chain is wrong.** Current order (payment reference -> service
   description -> note -> issuer) means an Amazon invoice's order number wins over its actual
   service description, and a document with only an issuer repeats the supplier name that already
   precedes it. Replace with composition, not single-field selection:
   `<payment method, German> · <service description> · <payment reference> · <property, if any>`,
   drop empty parts, trim to 255 chars by shortening the service description first, never the
   reference.
3. **Remove the default payment method.** 35 of 41 waiting documents have no payment method and all
   currently get `Überweisung` inserted by default -- an unrecognised direct debit would be
   mislabelled as a transfer, exactly what the payment-method-first rule exists to prevent.

**Fabian explicitly asked for an opinion here, not just implementation** (his own words: "Tell me
where you see it differently before you build. Section 2, last paragraph in particular"). The
choice is between (a) omit the payment-method part of the composed string when it's unknown, or
(b) block final approval until a payment method is set. Needs an actual answer with reasoning
before building, not a default pick.

Acceptance: a document with both a service description and a payment reference carries both, in
German, with the supplier name appearing only once in the voucher row. Acceptance item #2 in
section 11.
