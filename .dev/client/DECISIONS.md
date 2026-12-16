# Decisions

Index only. Each decision is its own file in `decisions/`, see `decisions/README.md` for the
shape and the rule against editing one in place. This table is derived from those files, keep it
in sync when adding or superseding one, don't let it drift.

| ID | Title | Status | Date | Area |
|---|---|---|---|---|
| [D-001](decisions/D-001-hide-technical-errors-behind-one-chokepoint.md) | Hide technical errors behind one chokepoint | active | 2026-10-15 | Error handling |
| [D-002](decisions/D-002-reports-and-tax-reserve-out-of-scope.md) | Reports and tax-reserve pages out of scope for van Oepen | active | 2026-10-15 | Scope |
| [D-003](decisions/D-003-one-planning-folder-not-two.md) | One planning folder, not two | active | 2026-10-15 | Housekeeping |
| [D-004](decisions/D-004-accepted-means-paid-stays-off.md) | accepted_means_it_was_paid stays off | active | 2026-11-12 | Commission settings |
| [D-005](decisions/D-005-bank-and-datev-screens-switched-off.md) | Bank and DATEV screens switched off | active | 2026-11-12 | Scope |
| [D-006](decisions/D-006-never-invent-a-lexware-payment-term.md) | Never invent a Lexware payment term | active | 2026-11-16 | Lexware integration |
| [D-007](decisions/D-007-living-immo-has-no-precedent-for-realised-price-writeback.md) | Living Immo has no precedent for the realised-price write-back | active | 2026-11-30 | PropStack integration |
| [D-008](decisions/D-008-propstack-native-realised-price-field-cannot-be-written.md) | PropStack's native Realisierter Preis field cannot be written via the API | active | 2026-11-30 | PropStack integration |
| [D-009](decisions/D-009-propstack-dropdown-fields-return-a-number-not-a-string.md) | PropStack Dropdown/Nutzer-Dropdown custom fields return a number, not a string | active | 2026-11-30 | PropStack integration |
| [D-010](decisions/D-010-lexware-webhook-already-registered-and-live.md) | Lexware payment/cancellation webhook already registered and live | active | 2026-11-30 | Lexware integration |
| [D-011](decisions/D-011-refuse-a-missing-vat-rate-instead-of-defaulting-it.md) | Refuse a missing VAT rate instead of defaulting it | active | 2026-12-04 | Lexware integration |
| [D-012](decisions/D-012-hard-block-invoice-creation-on-a-missing-seller-due-date.md) | Hard-block invoice creation on a missing seller due date | superseded by D-013 | 2026-12-04 | Commission deals |
| [D-013](decisions/D-013-do-not-block-invoice-creation-on-a-missing-seller-due-date.md) | Do not block invoice creation on a missing seller due date | active | 2026-12-04 | Commission deals |
| [D-014](decisions/D-014-referrer-turnover-schema-missing-from-production-after-deploy.md) | Referrer-turnover schema was missing from production after the code deployed (found and fixed same day) | active | 2026-12-04 | Deploy process |
| [D-015](decisions/D-015-migration-tracked-as-applied-but-ddl-never-ran-outgoing-invoice-filing-folder-id.md) | Migration tracked as applied but its DDL never ran -- outgoing_invoice_filing_folder_id (found and fixed same day) | active | 2026-12-07 | Deploy process |
| [D-016](decisions/D-016-third-migration-tracked-as-applied-ddl-never-ran-drop-outgoing-invoice-filing-folder-id.md) | Third occurrence: the DROP migration for outgoing_invoice_filing_folder_id never ran either (found and fixed same day) | active | 2026-12-09 | Deploy process |
| [D-017](decisions/D-017-v_documents_list-missing-is_direct_debit-column.md) | v_documents_list missing the is_direct_debit column -- broke the live Incoming Invoices screen (found and fixed same day) | active | 2026-12-16 | Deploy process |
