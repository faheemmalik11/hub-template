import { TABLE } from "./tables.ts";
import type { LexofficeContactSummary } from "./lexoffice-client.ts";

// deno-lint-ignore no-explicit-any
type Db = any;

export const SYNC_CUSTOMER_SOURCE = "upload";
export const SYNC_INVOICE_SOURCE = "lexoffice";
const MAX_TEXT_LENGTH = 200;

export interface StoredCustomer {
  id: string;
  companyId: string | null;
}

export interface StoredInvoice {
  id: string;
  companyId: string | null;
  customerId: string | null;
  statusSource: string | null;
  isTrashed: boolean;
}

export interface InvoiceValues {
  voucherId: string;
  customerId: string;
  invoiceNumber: string | null;
  status: string;
  invoiceDate: string | null;
  dueDate: string | null;
  amountGross: number | null;
  amountNet: number | null;
  reminderLevel: number | null;
  reminderDueDate: string | null;
}

export interface SyncStore {
  loadCustomerIdsByContactId(): Promise<Map<string, string>>;
  findCustomerByContactId(contactId: string): Promise<StoredCustomer | null>;
  createCustomer(contact: LexofficeContactSummary, fallbackName: string | null): Promise<string>;
  findInvoice(voucherId: string): Promise<StoredInvoice | null>;
  loadLastSyncAt(voucherIds: string[]): Promise<Map<string, string>>;
  saveInvoice(existing: StoredInvoice | null, values: InvoiceValues): Promise<void>;
}

function limited(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, MAX_TEXT_LENGTH) : null;
}

export function syncStoreFor(db: Db, companyId: string): SyncStore {
  async function findCustomerRow(contactId: string): Promise<StoredCustomer | null> {
    const { data, error } = await db
      .from(TABLE.customers)
      .select("id, company_id")
      .eq("accounting_external_id", contactId)
      .is("deleted_at", null)
      .maybeSingle();
    if (error) throw error;
    const row = data as { id: string; company_id: string | null } | null;
    return row ? { id: row.id, companyId: row.company_id } : null;
  }

  return {
    async loadCustomerIdsByContactId() {
      const { data, error } = await db
        .from(TABLE.customers)
        .select("id, accounting_external_id")
        .eq("company_id", companyId)
        .not("accounting_external_id", "is", null)
        .is("deleted_at", null);
      if (error) throw error;
      return new Map(
        ((data ?? []) as { id: string; accounting_external_id: string }[]).map((
          row,
        ) => [row.accounting_external_id, row.id]),
      );
    },

    findCustomerByContactId: findCustomerRow,

    async createCustomer(contact, fallbackName) {
      const countryCode = contact.countryCode?.trim().toUpperCase();
      const { data, error } = await db
        .from(TABLE.customers)
        .insert({
          company_id: companyId,
          accounting_external_id: contact.id,
          is_company: contact.isCompany,
          name: limited(contact.name) ?? limited(fallbackName) ?? "-",
          address_street: limited(contact.street),
          address_zip: limited(contact.zip),
          address_city: limited(contact.city),
          ...(countryCode && countryCode.length === 2 ? { address_country_code: countryCode } : {}),
          email: limited(contact.email),
          source: SYNC_CUSTOMER_SOURCE,
        })
        .select("id")
        .single();
      if (!error && data) return (data as { id: string }).id;
      if (error?.code === "23505") {
        const raced = await findCustomerRow(contact.id);
        if (raced && (raced.companyId === null || raced.companyId === companyId)) return raced.id;
      }
      throw new Error(`customer could not be saved: ${error?.message ?? "no row returned"}`);
    },

    async findInvoice(voucherId) {
      const { data, error } = await db
        .from(TABLE.outgoingInvoices)
        .select("id, company_id, customer_id, status_source, deleted_at")
        .eq("accounting_external_id", voucherId)
        .limit(10);
      if (error) throw error;
      const rows = (data ?? []) as {
        id: string;
        company_id: string | null;
        customer_id: string | null;
        status_source: string | null;
        deleted_at: string | null;
      }[];
      const row = rows.find((one) => !one.deleted_at) ?? rows[0];
      if (!row) return null;
      return {
        id: row.id,
        companyId: row.company_id,
        customerId: row.customer_id,
        statusSource: row.status_source,
        isTrashed: !!row.deleted_at,
      };
    },

    async loadLastSyncAt(voucherIds) {
      const { data, error } = await db
        .from(TABLE.outgoingInvoices)
        .select("accounting_external_id, last_sync_at")
        .eq("company_id", companyId)
        .in("accounting_external_id", voucherIds);
      if (error) throw error;
      const found = new Map<string, string>();
      for (
        const row of (data ?? []) as {
          accounting_external_id: string;
          last_sync_at: string | null;
        }[]
      ) {
        if (row.last_sync_at) found.set(row.accounting_external_id, row.last_sync_at);
      }
      return found;
    },

    async saveInvoice(existing, values) {
      const common = {
        invoice_number: values.invoiceNumber,
        invoice_date: values.invoiceDate,
        due_date: values.dueDate,
        amount_gross: values.amountGross,
        amount_net: values.amountNet,
        last_sync_at: new Date().toISOString(),
        ...(values.reminderLevel !== null
          ? { reminder_level: values.reminderLevel, reminder_due_date: values.reminderDueDate }
          : {}),
      };
      if (existing) {
        const { error } = await db
          .from(TABLE.outgoingInvoices)
          .update({
            ...common,
            ...(existing.statusSource === "manual" ? {} : { status: values.status }),
            ...(existing.customerId ? {} : { customer_id: values.customerId }),
          })
          .eq("id", existing.id);
        if (error) throw error;
        return;
      }
      const { error } = await db.from(TABLE.outgoingInvoices).insert({
        ...common,
        company_id: companyId,
        customer_id: values.customerId,
        accounting_external_id: values.voucherId,
        status: values.status,
        currency: "EUR",
        source: SYNC_INVOICE_SOURCE,
        created_by: "lexoffice-company-sync",
      });
      if (error) throw error;
    },
  };
}
