import { TABLE } from "./tables.ts";
import {
  type InvoiceValues,
  type SyncStore,
  syncStoreFor,
} from "./lexoffice-company-sync-store.ts";
import {
  companyKeyChannel,
  enabledCompanyKey,
  friendlyLexofficeError,
  getContactSummary,
  getInvoiceNetAmount,
  getLatestDunning,
  LEXOFFICE_INVOICE_LIST_STATUSES,
  LEXOFFICE_KEY_NAME,
  type LexofficeContactSummary,
  type LexofficeInvoiceListEntry,
  type LexofficeInvoiceListPage,
  type LexofficeInvoiceListStatus,
  listInvoiceVouchers,
  mapLexofficeVoucherStatus,
} from "./lexoffice-client.ts";

// deno-lint-ignore no-explicit-any
type Db = any;

const MAX_PAGES_PER_STATUS = 200;
export const MAX_DUNNING_LOOKUPS_PER_RUN = 100;
const MAX_LISTED_INVOICES_WITHOUT_CUSTOMER = 5;
const MAX_LISTED_NUMBER_LENGTH = 40;
const LOOKUP_ID_CHUNK = 100;

class HubDataError extends Error {}

async function inHub<T>(plainMessage: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (caught) {
    const raw = caught instanceof Error
      ? caught.message
      : (caught as { message?: string })?.message;
    console.error("lexoffice sync database error:", raw ?? String(caught));
    throw new HubDataError(plainMessage);
  }
}

export interface SyncReader {
  listInvoices(status: LexofficeInvoiceListStatus, page: number): Promise<LexofficeInvoiceListPage>;
  contact(contactId: string): Promise<LexofficeContactSummary>;
  latestDunning(
    invoiceId: string,
  ): Promise<{ level: number | null; dueDate: string | null } | null>;
  invoiceNetAmount(invoiceId: string): Promise<number | null>;
}

export function lexofficeReader(db: Db, apiKey: string): SyncReader {
  return {
    listInvoices: (status, page) => listInvoiceVouchers(db, apiKey, status, page),
    contact: (contactId) => getContactSummary(db, apiKey, contactId),
    latestDunning: (invoiceId) => getLatestDunning(db, apiKey, invoiceId),
    invoiceNetAmount: (invoiceId) => getInvoiceNetAmount(db, apiKey, invoiceId),
  };
}

export interface SyncOutcome {
  invoicesSynced: number;
  customersSynced: number;
  failures: string[];
  notes: string[];
}

function roundToCents(amount: number): number {
  return Math.round(amount * 100) / 100;
}

function plainDate(value: string | null): string | null {
  return value ? value.slice(0, 10) : null;
}

function errorText(error: unknown): string {
  if (error instanceof HubDataError) return error.message;
  const raw = error instanceof Error ? error.message : (error as { message?: string })?.message;
  return friendlyLexofficeError(raw ?? String(error));
}

export function describeSyncFailures(failures: string[]): string {
  const shown = failures.slice(0, 5).join("; ");
  const more = failures.length > 5 ? `; and ${failures.length - 5} more` : "";
  return `The sync was not complete. ${shown}${more}. Some invoices may be out of date. Please try again.`;
}

async function bestEffort<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch {
    return null;
  }
}

function mayBeChased(entry: LexofficeInvoiceListEntry, today: string): boolean {
  if (entry.voucherStatus === "overdue") return true;
  if (entry.voucherStatus !== "open") return false;
  const due = plainDate(entry.dueDate);
  return due !== null && due < today;
}

async function invoiceValuesFor(
  entry: LexofficeInvoiceListEntry,
  customerId: string,
  reader: SyncReader,
  dunning: { level: number | null; dueDate: string | null } | null,
): Promise<InvoiceValues> {
  let amountNet = entry.totalAmount != null && entry.taxAmount != null
    ? roundToCents(entry.totalAmount - entry.taxAmount)
    : null;
  if (amountNet === null) {
    const fetched = await bestEffort(() => reader.invoiceNetAmount(entry.id));
    amountNet = fetched === null ? null : roundToCents(fetched);
  }

  return {
    voucherId: entry.id,
    customerId,
    invoiceNumber: entry.voucherNumber,
    status: mapLexofficeVoucherStatus(
      entry.voucherStatus as Parameters<typeof mapLexofficeVoucherStatus>[0],
    ),
    invoiceDate: plainDate(entry.voucherDate),
    dueDate: plainDate(entry.dueDate),
    amountGross: entry.totalAmount,
    amountNet,
    reminderLevel: dunning?.level ?? null,
    reminderDueDate: dunning?.dueDate ?? null,
  };
}

function shortNumber(entry: LexofficeInvoiceListEntry): string {
  return (entry.voucherNumber ?? entry.id).slice(0, MAX_LISTED_NUMBER_LENGTH);
}

async function leastRecentlyRefreshedFirst(
  store: SyncStore,
  chased: LexofficeInvoiceListEntry[],
): Promise<LexofficeInvoiceListEntry[]> {
  const lastSyncAt = new Map<string, string>();
  for (let from = 0; from < chased.length; from += LOOKUP_ID_CHUNK) {
    const ids = chased.slice(from, from + LOOKUP_ID_CHUNK).map((one) => one.id);
    const found = await bestEffort(() => store.loadLastSyncAt(ids));
    if (found) { for (const [id, at] of found) lastSyncAt.set(id, at); }
  }
  return [...chased].sort((a, b) => {
    const left = lastSyncAt.get(a.id) ?? "";
    const right = lastSyncAt.get(b.id) ?? "";
    if (left !== right) return left < right ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export async function syncCompanyInvoices(
  companyId: string,
  reader: SyncReader,
  store: SyncStore,
  deadlineAt: number,
  clock: () => number = Date.now,
): Promise<SyncOutcome> {
  const outcome: SyncOutcome = {
    invoicesSynced: 0,
    customersSynced: 0,
    failures: [],
    notes: [],
  };
  const today = new Date(clock()).toISOString().slice(0, 10);
  const withoutCustomer: LexofficeInvoiceListEntry[] = [];
  const customerIdByContactId = await inHub(
    "The customers of this company could not be read in the Hub.",
    () => store.loadCustomerIdsByContactId(),
  );

  async function customerIdFor(entry: LexofficeInvoiceListEntry): Promise<string | null> {
    if (!entry.contactId) return null;
    const known = customerIdByContactId.get(entry.contactId);
    if (known) return known;

    const customerNotSaved = `The customer of invoice ${
      shortNumber(entry)
    } could not be saved in the Hub.`;
    const stored = await inHub(
      customerNotSaved,
      () => store.findCustomerByContactId(entry.contactId!),
    );
    if (stored) {
      if (stored.companyId !== null && stored.companyId !== companyId) return null;
      customerIdByContactId.set(entry.contactId, stored.id);
      return stored.id;
    }

    const contact = await reader.contact(entry.contactId);
    const createdId = await inHub(
      customerNotSaved,
      () => store.createCustomer(contact, entry.contactName),
    );
    customerIdByContactId.set(entry.contactId, createdId);
    outcome.customersSynced++;
    return createdId;
  }

  const listed: { status: LexofficeInvoiceListStatus; entry: LexofficeInvoiceListEntry }[] = [];
  let readStopped = false;
  for (const status of LEXOFFICE_INVOICE_LIST_STATUSES) {
    let isLastPage = false;
    for (let page = 0; !isLastPage; page++) {
      if (page >= MAX_PAGES_PER_STATUS) {
        outcome.failures.push(`the list of ${status} invoices is too long to read in one run`);
        break;
      }
      if (clock() > deadlineAt) {
        outcome.failures.push(`the time limit was reached before the ${status} invoices were read`);
        readStopped = true;
        break;
      }
      try {
        const result = await reader.listInvoices(status, page);
        for (const entry of result.entries) listed.push({ status, entry });
        isLastPage = result.isLastPage;
      } catch (error) {
        outcome.failures.push(`the ${status} invoices could not be read (${errorText(error)})`);
        break;
      }
    }
    if (readStopped) break;
  }

  const chased = listed.map((one) => one.entry).filter((one) => mayBeChased(one, today));
  const lookupOrder = await leastRecentlyRefreshedFirst(store, chased);
  const mayLookUp = new Set(lookupOrder.slice(0, MAX_DUNNING_LOOKUPS_PER_RUN).map((one) => one.id));
  let dunningLookupsSkipped = 0;

  for (const { status, entry } of listed) {
    if (clock() > deadlineAt) {
      outcome.failures.push(
        `the time limit was reached while the ${status} invoices were being saved`,
      );
      break;
    }
    try {
      const customerId = await customerIdFor(entry);
      if (!customerId) {
        withoutCustomer.push(entry);
        continue;
      }
      const invoiceNotSaved = `Invoice ${shortNumber(entry)} could not be saved in the Hub.`;
      const existing = await inHub(invoiceNotSaved, () => store.findInvoice(entry.id));
      if (
        existing &&
        (existing.isTrashed || (existing.companyId && existing.companyId !== companyId))
      ) {
        continue;
      }
      let dunning = null;
      if (mayBeChased(entry, today)) {
        if (mayLookUp.has(entry.id)) {
          dunning = await bestEffort(() => reader.latestDunning(entry.id));
        } else {
          dunningLookupsSkipped++;
        }
      }
      const values = await invoiceValuesFor(entry, customerId, reader, dunning);
      await inHub(invoiceNotSaved, () => store.saveInvoice(existing, values));
      outcome.invoicesSynced++;
    } catch (error) {
      outcome.failures.push(
        error instanceof HubDataError
          ? error.message.replace(
            / could not be saved in the Hub\.$/,
            " could not be saved in the Hub",
          )
          : `invoice ${shortNumber(entry)} could not be saved (${errorText(error)})`,
      );
    }
  }

  if (withoutCustomer.length > 0) {
    const count = withoutCustomer.length;
    const examples = withoutCustomer
      .slice(0, MAX_LISTED_INVOICES_WITHOUT_CUSTOMER)
      .map(shortNumber)
      .join(", ");
    outcome.failures.push(
      `${count} ${
        count === 1 ? "invoice has" : "invoices have"
      } no customer in this company (for example ${examples})`,
    );
  }
  if (dunningLookupsSkipped > 0) {
    outcome.notes.push(
      `Reminder levels were not refreshed for ${dunningLookupsSkipped} ${
        dunningLookupsSkipped === 1 ? "invoice" : "invoices"
      }. They are refreshed on the next run.`,
    );
  }

  return outcome;
}

export type SyncTrigger = "user" | "cron";

export interface CompanySyncResult {
  companyId: string;
  status: "success" | "error";
  invoicesSynced: number;
  customersSynced: number;
  error?: string;
  note?: string;
}

export const NO_KEY_MESSAGE =
  "This company has no LexOffice key that is switched on. Save a key and switch it on first.";

export async function runCompanySync(
  db: Db,
  companyId: string,
  triggeredBy: SyncTrigger,
  deadlineAt: number,
  readerFor: (apiKey: string) => SyncReader = (apiKey) => lexofficeReader(db, apiKey),
  clock: () => number = Date.now,
): Promise<CompanySyncResult> {
  let invoicesSynced = 0;
  let customersSynced = 0;
  let error: string | undefined;
  let note: string | undefined;

  try {
    const apiKey = await enabledCompanyKey(db, companyId);
    if (!apiKey) {
      error = NO_KEY_MESSAGE;
    } else if (clock() > deadlineAt) {
      error =
        "This company was not synced because the time limit of the run was reached. Please run it again.";
    } else {
      const outcome = await syncCompanyInvoices(
        companyId,
        readerFor(apiKey),
        syncStoreFor(db, companyId),
        deadlineAt,
        clock,
      );
      invoicesSynced = outcome.invoicesSynced;
      customersSynced = outcome.customersSynced;
      if (outcome.failures.length > 0) error = describeSyncFailures(outcome.failures);
      if (outcome.notes.length > 0) note = outcome.notes.join(" ");
    }
  } catch (caught) {
    error = errorText(caught);
  }

  const { error: logError } = await db.from(TABLE.lexofficeSyncLog).insert({
    company_id: companyId,
    status: error ? "error" : "success",
    invoices_synced: invoicesSynced,
    customers_synced: customersSynced,
    error_message: error ?? note ?? null,
    triggered_by: triggeredBy,
  });
  if (logError) console.error("lexoffice sync log could not be written:", logError.message);

  return {
    companyId,
    status: error ? "error" : "success",
    invoicesSynced,
    customersSynced,
    ...(error ? { error } : {}),
    ...(note && !error ? { note } : {}),
  };
}

export async function companyIdsWithEnabledKey(db: Db): Promise<string[]> {
  const { data, error } = await db
    .from(TABLE.lexofficeCompanySettings)
    .select("company_id")
    .eq("is_enabled", true);
  if (error) throw error;
  const enabled = ((data ?? []) as { company_id: string }[]).map((row) => row.company_id);
  if (enabled.length === 0) return [];

  const { data: keys, error: keysError } = await db
    .from(TABLE.credentials)
    .select("channel_key")
    .eq("name", LEXOFFICE_KEY_NAME)
    .in("channel_key", enabled.map(companyKeyChannel));
  if (keysError) throw keysError;
  const withKey = new Set(
    ((keys ?? []) as { channel_key: string }[]).map((row) => row.channel_key),
  );
  return enabled.filter((id) => withKey.has(companyKeyChannel(id)));
}
