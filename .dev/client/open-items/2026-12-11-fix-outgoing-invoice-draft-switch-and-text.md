# 2026-12-11, ASK, turn on finalise-in-Lexware and add accompanying invoice text templates

Source: conversation/2026-12-11-1404-client-briefing-faheem-11dez2026.md, section 7
Status: new

Two faults on outgoing invoices:

1. **`invoice_settings.finalise_in_lexware` is off in production**, so every commission invoice the
   Hub creates is created as a draft. Drafts consume invoice numbers and tear gaps in the sequence
   -- three already consumed in November this way. The rule is unchanged (create and finalise in the
   same step) -- turn it on. If there's a reason it was switched off, surface that before changing it
   rather than assuming it was a mistake.
2. **No accompanying text on the invoice at all.** Payload carries one line item
   (`Maklerprovision: <property>`) plus address/terms/shipping/tax -- nothing else. Lexware's invoice
   API offers `title`, `introduction`, `remark`; none exist in the Hub's own type. `title` confirmed
   working against the API; `introduction`/`remark` documented but untested. Add editable templates
   in invoice settings with placeholders for property, deal side, notary date -- **wording is the
   client's to approve** (printed on the buyer/seller-facing PDF), ship a proposal, not a fixed
   string. Per briefing section 12, invoice wording is explicitly not ours to decide unilaterally.

Acceptance: an approved deal produces a finalised, numbered invoice (no draft), with the
accompanying text rendering on the PDF with placeholders filled. Acceptance item #8 in section 11.
