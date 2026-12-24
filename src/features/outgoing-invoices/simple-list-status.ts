import { todayLocal } from "@/lib/data/format";
import type { OutgoingInvoice } from "@/lib/data/types";

export type OutgoingStatusValue = "draft" | "open" | "overdue" | "paid" | "voided";

export const OUTGOING_STATUS_VALUES: readonly OutgoingStatusValue[] = [
  "draft",
  "open",
  "overdue",
  "paid",
  "voided",
];

export function paymentDueOn(invoice: OutgoingInvoice) {
  return invoice.due_date ?? invoice.expected_payment_on ?? null;
}

export function effectiveStatus(status: string, dueDate: string | null): OutgoingStatusValue {
  if (status === "paidoff" || status === "paid") return "paid";
  if (status === "voided" || status === "cancelled") return "voided";
  if (status === "draft") return "draft";
  return !!dueDate && dueDate < todayLocal() ? "overdue" : "open";
}

export function lexwareInvoiceUrl(id: string): string {
  return `https://app.lexware.de/vouchers#!/VoucherList//Invoice/${id}`;
}
