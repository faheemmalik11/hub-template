# 2026-11-26/2026-12-01, ASK, payment_term_label_buyer / payment_term_label_seller both empty

Fabian, 26 Nov: "payment_term_label_buyer [and] payment_term_label_seller [are both empty]. The
seller's term is not a number of days; it is a condition -- 'bei Eingang der
Kaufpreiszahlung'. If that wording is not printed on the invoice, the recipient sees a date with
no explanation. Please fill both labels."
Source: .dev/client/conversation/2026-11-26-client/files/message-fabian-to-faheem-26nov2026.md,
.dev/client/conversation/2026-12-01-1205-client.md
Status: done

Resolved -- already shipped before this session, confirmed live 2026-12-04, nothing further needed.
`supabase/migrations/20261127093000_payment_term_labels_wired_in.sql`
(`supabase/schema/0101_payment_term_labels_wired_in.sql`) backfilled both columns with sane
defaults: buyer "Zahlbar innerhalb von {{days}} Tagen, ohne Abzug.", seller "Fällig bei Eingang der
Kaufpreiszahlung." -- exactly Fabian's own wording. Confirmed live: both columns are populated on
the real `invoice_settings` row. Confirmed in code: `supabase/functions/lexoffice-invoice-push/
index.ts` (around line 278) already reads `paymentTermLabelBuyer`/`paymentTermLabelSeller` per
side, falling back to the shared template only if a side's own label is empty, and interpolates
`{{days}}` into whichever one is used -- harmless no-op on the seller label, which has no
`{{days}}` token.
