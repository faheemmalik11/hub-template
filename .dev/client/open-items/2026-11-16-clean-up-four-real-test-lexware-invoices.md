# 2026-11-16, ASK, clean up four real test Lexware invoices

Corrected, checked directly in Lexware (not just the Hub's DB), 30 Nov 2026: there are 18, not
four. The Hub's own database shows nothing because the Hub-side rows were already deleted at some
point -- but Lexware itself keeps every voucher it was ever given, voided or not, so they are
still there and still visible to Ayla:
- 15 voided ("storniert"), RE202611-0174 through -0188, dated 13-17 Nov 2026, combined well over
  €100,000 in cancelled commission amounts (mostly €14,845.25 repeated, "TEST Buyer"/"TEST
  Seller", plus one €8,913/€8,925 pair and one €1.19). These cannot be deleted, only voided, and
  already are -- nothing further to do on these without Lexware's own support.
- 3 drafts ("Entwurf"), RE202611-0196/0197/0198, dated 26 Nov 2026, €1,190.00 each, "TEST Seller -
  Provision". Deleted directly in Lexware, 30 Nov 2026 (confirmed by explicit instruction); the
  "Entwürfe" count dropped from 3 to 0 and the three voucher numbers no longer appear.
The 15 voided ones are the only remainder and cannot be removed any further -- Lexware only
allows voiding, not deleting, once a voucher is finalised. Nothing left to do here without
Lexware's own support, if even that's possible.
Source: .dev/client/history/sessions/2026-11/2026-11-16-payment-due-date-testing-and-lexware-dunning-fix.md
Status: done
