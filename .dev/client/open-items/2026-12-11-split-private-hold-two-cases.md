# 2026-12-11, ASK, split private_hold into two genuinely different cases

Source: conversation/2026-12-11-1404-client-briefing-faheem-11dez2026.md, section 6
Status: done, proven live (see below) -- this header was left stale until 14 Dec's index audit

`private_hold` is one flag today, but covers two situations that must be handled oppositely:

- **Paid privately** (the 13 currently flagged, from a private portal account): must never reach
  Lexware. Block transfer hard, not by convention/UI-only.
- **Bought privately but paid from the company account** (a company card used for a private
  purchase): *must* reach Lexware, since the money left the company account -- booked against the
  shareholder as a private withdrawal. Needs a new category mapped to Lexware's `Privatentnahmen`,
  which only accepts VAT rate 0 (rejects 19% with a 406) -- such a document must be sent at a zero
  rate even though the invoice itself shows 19%.

Acceptance: a document flagged as privately paid cannot be transferred; a document in the new
private-withdrawal category transfers successfully at a zero rate. Acceptance item #7 in section 11.

## 2026-12-11, code + category done; acceptance (real document) still pending

Code built on `dev` (uncommitted): `private_hold` hard-blocked unconditionally at the claim query;
`ZERO_RATE_OVERRIDE_CATEGORY` regex (`Privatentnahmen|Privateinlagen`) added to
`lexoffice-document-push/index.ts`, matched against the category's own `lexware_category_id` via
`categoryRateRule()` -- forces VAT rate/tax to 0 regardless of what the invoice shows.

The category itself (deliberately not created by the agent that built the code) is now live:
verified directly against Lexware's real `/v1/posting-categories` API, not guessed --
`Privatentnahmen`, id `16d04a25-fd91-11e1-a21f-0800200c9a66`, `type: outgo`, group `Privat`. Created
`categories` row `PRIVATE_WITHDRAWAL` ("Private Entnahme (Firmenkonto)", direction `incoming`,
`lexware_category_id` set to that id) and `category_account_mapping` row (account `2100`,
`Privatentnahmen allgemein` -- matches the client's own chart of accounts exactly, confirmed from
the account list read 11 Dec -- `confirmed_at` left null, provisional).

Not done: a real document hasn't been assigned this category and pushed through to prove the
zero-rate override actually fires end to end (acceptance item #7's real test). Code is uncommitted
on `dev`.

## 2026-12-11, proven live (acceptance item #7 done)

Document `d1fee6fa-d652-4093-a035-983c927c2164` (Kai-Michael van Dornick, invoice DE6000NYTU1GJI,
182,95 EUR, a Lego set, ordered by Lea van Oepen, billed to the company) assigned the
`PRIVATE_WITHDRAWAL` category through the real Hub UI (category dropdown, not typed), due date set
via the date picker, confirmed, and walked through the real workflow (In Prüfung -> Freigegeben
Assistenz as Ayla Senel -> Freigegeben Vorgesetzter as Lea van Oepen, real "Freigeben und an Lexware
senden?" dialog).

Verified directly in Lexware: voucher DE6000NYTU1GJI, Kontakt Kai-Michael van Dornick, Betrag
182,95 EUR, "Art der Ausgabe: Privatentnahmen · Keine" -- booked at 0% VAT under Privatentnahmen,
even though the source invoice shows 19%. The `ZERO_RATE_OVERRIDE_CATEGORY` override fires correctly
end to end on a real document.

Note: manually marking this document "Bezahlt (manuell)" first failed with a permission error
("not permitted: marking invoice paid requires the payment perm...") under both Lea van Oepen
(Geschäftsführung) and Ayla Senel (Buchhaltung) roles -- left as "Noch offen" and the push still
succeeded, since the "Zu prüfen" IBAN warning is advisory only, not a hard block. Worth a look
separately: which role actually holds the payment-marking permission in this catalogue.
