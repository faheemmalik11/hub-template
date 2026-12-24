import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFeatureGate } from "@/data/use-feature";
import { PERMISSIONS } from "@/config/permissions";

import { TABLE } from "@/config/tables";
import { EDGE_FUNCTION } from "@/config/edge-functions";
import { SINGLETON_ROW_ID, STALE, actorEmail, insertChangeHistory, sb } from "@/data/client";
import { queryKeys } from "@/data/keys";
import {
  FILE_URL_STALE,
  fetchAllRows,
  hasNextInfinitePage,
  invalidateMatchState,
  requiredReason,
  type InfinitePage,
} from "@/data/shared";
import { getOutgoingInvoiceFileUrl } from "@/lib/api/outgoing-invoice-files.functions";
import { extractOutgoingInvoiceFields } from "@/lib/api/outgoing-invoice-extraction.functions";
import { createUploadedOutgoingInvoice } from "@/lib/api/outgoing-invoice-upload.functions";
import type { Customer, OutgoingInvoice, OutgoingVoucherStatus } from "@/lib/data/types";
import { edgeFunctionErrorText, todayLocal } from "@/lib/data/format";
import type { OutgoingInvoiceUploadMime } from "@/lib/api/outgoing-invoice-shared";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";

// ---- Outgoing invoices & customers (Briefing Screen 15; migration 0052) ----
// customers/outgoing_invoices postdate the generated Database type, so reads go through the
// untyped `sb` cast, same as `objekte`.

export interface CustomersFilter {
  companyId?: string;
  search?: string;
}

export function useCustomers(filter?: CustomersFilter) {
  const companyId = filter?.companyId;
  const search = (filter?.search ?? "").trim().toLowerCase();
  return useQuery({
    queryKey: ["customers", companyId ?? null, search],
    staleTime: STALE,
    queryFn: async (): Promise<Customer[]> => {
      // Paged: an unranged request silently truncates past the project's Max Rows cap instead of erroring.
      if (!search) {
        return fetchAllRows<Customer>((from, to, withCount) => {
          let query = sb
            .from(TABLE.customers)
            .select("*", withCount ? { count: "exact" } : undefined)
            .is("deleted_at", null);
          if (companyId) query = query.eq("company_id", companyId);
          return query.order("name", { ascending: true }).range(from, to);
        });
      }
      const escaped = search.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
      return fetchAllRows<Customer>((from, to, withCount) => {
        let query = sb
          .from(TABLE.vCustomersSearch)
          .select("*", withCount ? { count: "exact" } : undefined)
          .is("deleted_at", null)
          .like("search_text", `%${escaped}%`);
        if (companyId) query = query.eq("company_id", companyId);
        return query.order("name", { ascending: true }).range(from, to);
      });
    },
  });
}

export type CustomerListSort = "name" | "gesellschaft" | "anzahl" | "summe" | "ueberfaellig";

export interface CustomerPageFilter {
  companyId?: string;
  search?: string;
  onlyOverdue?: boolean;
  withoutEmail?: boolean;
  sort: CustomerListSort;
  dir: "asc" | "desc";
  page: number;
  pageSize: number;
}

export interface CustomerPageRow {
  customer: Customer;
  invoiceCount: number;
  invoiceTotal: number;
  overdueCount: number;
}

export function useCustomerPage(filter: CustomerPageFilter) {
  const search = (filter.search ?? "").trim();
  return useQuery({
    queryKey: ["customers", "page", { ...filter, search }],
    staleTime: STALE,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<{ rows: CustomerPageRow[]; total: number }> => {
      const { data: page, error: pageError } = await sb.rpc("customer_page", {
        p_company: filter.companyId ?? null,
        p_search: search,
        p_only_overdue: filter.onlyOverdue ?? false,
        p_without_email: filter.withoutEmail ?? false,
        p_sort: filter.sort,
        p_dir: filter.dir,
        p_limit: filter.pageSize,
        p_offset: (filter.page - 1) * filter.pageSize,
      });
      if (pageError) throw pageError;
      const records = (page ?? []) as {
        id: string;
        invoice_count: number | string;
        invoice_total: number | string;
        overdue_count: number | string;
        total_count: number | string;
      }[];
      const total = Number(records[0]?.total_count ?? 0);
      if (records.length === 0) return { rows: [], total };
      const { data, error } = await sb
        .from(TABLE.customers)
        .select("*")
        .in(
          "id",
          records.map((r) => r.id),
        );
      if (error) throw error;
      const byId = new Map(((data ?? []) as Customer[]).map((row) => [row.id, row]));
      const rows = records.flatMap((r) => {
        const customer = byId.get(r.id);
        return customer
          ? [
              {
                customer,
                invoiceCount: Number(r.invoice_count),
                invoiceTotal: Number(r.invoice_total),
                overdueCount: Number(r.overdue_count),
              },
            ]
          : [];
      });
      return { rows, total };
    },
  });
}

export function useCustomerListFacets() {
  return useQuery({
    queryKey: ["customers", "facets"],
    staleTime: STALE,
    queryFn: async (): Promise<{
      companyCodes: string[];
      overdueCustomers: number;
      customersWithoutEmail: number;
    }> => {
      const { data, error } = await sb.rpc("customer_list_facets");
      if (error) throw error;
      const records = (data ?? []) as {
        company_code: string | null;
        overdue_customers: number | string | null;
        customers_without_email: number | string | null;
      }[];
      const summary = records.find((r) => r.company_code == null);
      return {
        companyCodes: records
          .flatMap((r) => (r.company_code ? [r.company_code] : []))
          .sort((a, b) => a.localeCompare(b)),
        overdueCustomers: Number(summary?.overdue_customers ?? 0),
        customersWithoutEmail: Number(summary?.customers_without_email ?? 0),
      };
    },
  });
}

export function useCustomer(id: string) {
  return useQuery({
    queryKey: ["customer", id],
    enabled: !!id,
    staleTime: STALE,
    queryFn: async (): Promise<Customer | null> => {
      const { data, error } = await sb.from(TABLE.customers).select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return (data as Customer) ?? null;
    },
  });
}

export function useCreateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      companyId: string | null;
      isCompany: boolean;
      name: string;
      contactPerson?: string | null;
      email?: string | null;
      phone?: string | null;
      addressStreet?: string | null;
      addressZip?: string | null;
      addressCity?: string | null;
      addressCountryCode?: string;
      vatId?: string | null;
      crmExternalId?: string | null;
    }): Promise<Customer> => {
      const { data, error } = await sb
        .from(TABLE.customers)
        .insert({
          company_id: args.companyId,
          is_company: args.isCompany,
          name: args.name,
          contact_person: args.contactPerson ?? null,
          email: args.email ?? null,
          phone: args.phone ?? null,
          address_street: args.addressStreet ?? null,
          address_zip: args.addressZip ?? null,
          address_city: args.addressCity ?? null,
          address_country_code: args.addressCountryCode ?? "DE",
          vat_id: args.vatId ?? null,
          source: args.crmExternalId ? "crm" : "app",
          crm_external_id: args.crmExternalId ?? null,
        })
        .select("*")
        .single();
      if (error) throw error;
      return data as Customer;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["customers"] }),
  });
}

// Purely local: unlike the sibling Immonetz Hub, this Hub has no LexOffice mirror, so this row IS the master record.
export function useUpdateCustomer(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      name: string;
      salutation?: string | null;
      contactPerson?: string | null;
      email?: string | null;
      phone?: string | null;
      addressStreet?: string | null;
      addressZip?: string | null;
      addressCity?: string | null;
      vatId?: string | null;
      taxNumber?: string | null;
      customerNumber?: string | null;
    }) => {
      const { error } = await sb
        .from(TABLE.customers)
        .update({
          name: args.name,
          salutation: args.salutation ?? null,
          contact_person: args.contactPerson ?? null,
          email: args.email ?? null,
          phone: args.phone ?? null,
          address_street: args.addressStreet ?? null,
          address_zip: args.addressZip ?? null,
          address_city: args.addressCity ?? null,
          vat_id: args.vatId ?? null,
          tax_number: args.taxNumber ?? null,
          customer_number: args.customerNumber ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", customerId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["customer", customerId] });
    },
  });
}

export function useSoftDeleteCustomer(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (reason: string) => {
      const actor = await actorEmail();
      const { error } = await sb
        .from(TABLE.customers)
        .update({
          deleted_at: new Date().toISOString(),
          deleted_by: actor,
          delete_reason: requiredReason(reason),
        })
        .eq("id", customerId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["customer", customerId] });
    },
  });
}

export interface OutgoingInvoiceFilter {
  companyId?: string;
  customerId?: string;
  dealId?: string;
  search?: string;
}

async function matchingCustomerIds(search: string): Promise<string[]> {
  const { data, error } = await sb.from(TABLE.customers).select("id").ilike("name", `%${search}%`);
  if (error) throw error;
  return (data ?? []).map((c: { id: string }) => c.id);
}

const OUTGOING_INVOICE_LIST_SELECT =
  `*, ${TABLE.customers}(*), ` +
  `deal:${TABLE.deals}(id, property_label, property:${TABLE.properties}(external_id)), ` +
  `filing:${TABLE.outgoingInvoiceFiles}(external_id, web_url, filing_requested_at, filing_error), ` +
  `company:${TABLE.companies}(outgoing_invoice_filing_binding)`;

export type OutgoingInvoiceListStatus = "draft" | "open" | "overdue" | "paid" | "voided";
export type OutgoingInvoiceListSort = "date" | "customer" | "amount" | "due";

export interface OutgoingInvoicePageFilter {
  companyId?: string;
  search?: string;
  status?: OutgoingInvoiceListStatus;
  sort: OutgoingInvoiceListSort;
  dir: "asc" | "desc";
  page: number;
  pageSize: number;
}

export function useOutgoingInvoicePage(filter: OutgoingInvoicePageFilter) {
  const enabled = useFeatureGate(PERMISSIONS.pageOutgoingInvoices);
  const search = (filter.search ?? "").trim();
  const today = todayLocal();
  return useQuery({
    queryKey: ["outgoing_invoices", "page", { ...filter, search, today }],
    staleTime: STALE,
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<{ rows: OutgoingInvoice[]; total: number }> => {
      const { data: page, error: pageError } = await sb.rpc("outgoing_invoice_page", {
        p_company: filter.companyId ?? null,
        p_search: search,
        p_status: filter.status ?? null,
        p_sort: filter.sort,
        p_dir: filter.dir,
        p_limit: filter.pageSize,
        p_offset: (filter.page - 1) * filter.pageSize,
        p_today: today,
      });
      if (pageError) throw pageError;
      const ids = ((page ?? []) as { id: string; total_count: number }[]).map((r) => r.id);
      const total = Number(((page ?? []) as { total_count: number }[])[0]?.total_count ?? 0);
      if (ids.length === 0) return { rows: [], total };
      const { data, error } = await sb
        .from(TABLE.outgoingInvoices)
        .select(OUTGOING_INVOICE_LIST_SELECT)
        .in("id", ids);
      if (error) throw error;
      const byId = new Map(((data ?? []) as OutgoingInvoice[]).map((row) => [row.id, row]));
      const rows = ids.flatMap((id) => {
        const row = byId.get(id);
        return row ? [row] : [];
      });
      return { rows, total };
    },
  });
}

export interface OutgoingInvoiceQueueFigures {
  count: number;
  amountGross: number;
}

export function useOutgoingInvoiceQueue(filter: { companyId?: string; search?: string }) {
  const enabled = useFeatureGate(PERMISSIONS.pageOutgoingInvoices);
  const search = (filter.search ?? "").trim();
  const today = todayLocal();
  return useQuery({
    queryKey: ["outgoing_invoices", "queue", { companyId: filter.companyId ?? "", search, today }],
    staleTime: STALE,
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Record<string, OutgoingInvoiceQueueFigures>> => {
      const { data, error } = await sb.rpc("outgoing_invoice_queue", {
        p_company: filter.companyId ?? null,
        p_search: search,
        p_today: today,
      });
      if (error) throw error;
      return Object.fromEntries(
        (
          (data ?? []) as {
            effective_status: string;
            invoice_count: number;
            amount_gross: number;
          }[]
        ).map((r) => [
          r.effective_status,
          { count: Number(r.invoice_count), amountGross: Number(r.amount_gross) },
        ]),
      );
    },
  });
}

export function useOutgoingInvoices(filter?: OutgoingInvoiceFilter) {
  // The overview reads this, so it runs for a client who bills nobody and has the page switched off.
  const enabled = useFeatureGate(PERMISSIONS.pageOutgoingInvoices);
  const search = (filter?.search ?? "").trim();
  return useQuery({
    queryKey: ["outgoing_invoices", { ...filter, search }],
    staleTime: STALE,
    enabled,
    queryFn: async (): Promise<OutgoingInvoice[]> => {
      const customerIds = search ? await matchingCustomerIds(search) : null;
      // fetchAllRows works around the platform's per-request row cap — see its own comment, and
      // the identical fix on useBelege/useBankTransactions above for how this was found.
      return fetchAllRows<OutgoingInvoice>((from, to, withCount) => {
        let query = sb
          .from(TABLE.outgoingInvoices)
          .select(OUTGOING_INVOICE_LIST_SELECT, withCount ? { count: "exact" } : undefined)
          .is("deleted_at", null);
        if (filter?.companyId) query = query.eq("company_id", filter.companyId);
        if (filter?.customerId) query = query.eq("customer_id", filter.customerId);
        if (filter?.dealId) query = query.eq("deal_id", filter.dealId);
        if (search) {
          query =
            customerIds && customerIds.length > 0
              ? query.or(
                  `invoice_number.ilike.%${search}%,customer_id.in.(${customerIds.join(",")})`,
                )
              : query.ilike("invoice_number", `%${search}%`);
        }
        return query
          .order("invoice_date", { ascending: false })
          .range(from, to) as unknown as Promise<{
          data: OutgoingInvoice[] | null;
          error: unknown;
          count?: number | null;
        }>;
      });
    },
  });
}

export interface OutgoingInvoiceAmount {
  invoice_date: string | null;
  amount_gross: number | null;
  status: OutgoingInvoice["status"];
  due_date: string | null;
  expected_payment_on?: string | null;
}

export function useOutgoingInvoiceAmounts() {
  const enabled = useFeatureGate(PERMISSIONS.pageOutgoingInvoices);
  return useQuery({
    queryKey: ["outgoing_invoices", "amounts"],
    staleTime: STALE,
    enabled,
    queryFn: async (): Promise<OutgoingInvoiceAmount[]> =>
      fetchAllRows<OutgoingInvoiceAmount>(
        (from, to, withCount) =>
          sb
            .from(TABLE.outgoingInvoices)
            .select(
              "invoice_date, amount_gross, status, due_date, expected_payment_on",
              withCount ? { count: "exact" } : undefined,
            )
            .is("deleted_at", null)
            .order("invoice_date", { ascending: false })
            .order("id")
            .range(from, to) as unknown as Promise<{
            data: OutgoingInvoiceAmount[] | null;
            error: unknown;
            count?: number | null;
          }>,
      ),
  });
}

// A deal-generated outgoing invoice (create_deal_invoices, migration 0011) is created with no
// invoice_number: this business issues the actual invoice number outside the Hub and staff type
// it in here afterwards, the same manual write-back the client asked for on the deal/property.
export function useSetOutgoingInvoiceNumber(invoiceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (invoiceNumber: string) => {
      const { error } = await sb
        .from(TABLE.outgoingInvoices)
        .update({ invoice_number: invoiceNumber, updated_at: new Date().toISOString() })
        .eq("id", invoiceId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["outgoing_invoices"] });
      qc.invalidateQueries({ queryKey: queryKeys.deals.all });
    },
  });
}

export function useSyncInvoiceToLexoffice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (outgoingInvoiceId: string) => {
      const { data, error } = await sb.functions.invoke(EDGE_FUNCTION.lexofficeInvoicePush, {
        body: { outgoing_invoice_id: outgoingInvoiceId },
      });
      if (error) throw new Error(await edgeFunctionErrorText(error));
      const result = (data ?? {}) as { error?: string; lexofficeInvoiceId?: string };
      if (result.error) throw new Error(result.error);
      return result;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["outgoing_invoices"] }),
  });
}

export function useFileOutgoingInvoiceToSharePoint() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (outgoingInvoiceId: string) => {
      const { data, error } = await sb.functions.invoke(EDGE_FUNCTION.outgoingInvoiceFiling, {
        body: { outgoing_invoice_id: outgoingInvoiceId },
      });
      if (error) throw new Error(await edgeFunctionErrorText(error));
      const result = (data ?? {}) as { error?: string; skipped?: string; webUrl?: string };
      if (result.error) throw new Error(result.error);
      return result;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["outgoing_invoices"] }),
  });
}

export function useMarkOutgoingInvoiceAccountingChecked() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (outgoingInvoiceId: string) => {
      const actor = await actorEmail();
      const { error } = await sb
        .from(TABLE.outgoingInvoices)
        .update({
          accounting_checked_at: new Date().toISOString(),
          accounting_checked_by: actor,
        })
        .eq("id", outgoingInvoiceId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["outgoing_invoices"] }),
  });
}

export interface OpenOutgoingInvoicesInfiniteFilter {
  q?: string;
  /** invoice_date range — the outgoing equivalent of document_date. */
  fromDate?: string;
  toDate?: string;
  createdAtFromDate?: string;
  createdAtToDate?: string;
  sort?: "document_date" | "created_at" | "amount" | "name";
  dir?: "asc" | "desc";
  pageSize: number;
}

// Outgoing-invoice counterpart to useOpenBelegeInfinite, for the same Link-Manually picker in its
// "outgoing" direction (migration 0045). "Open" is status='open' — set/withdrawn by the
// same confirmed-bank-match coverage rule as belege.paid_at (docs/AUSGANGSRECHNUNGEN_UPLOAD.md), so
// it correctly excludes drafts and voided invoices too, not just fully-matched ones (the client-
// filtered version this replaces only checked coverage, so a draft could show up as "open" to link).
export function useOpenOutgoingInvoicesInfinite(
  filter: OpenOutgoingInvoicesInfiniteFilter,
  opts?: { enabled?: boolean },
) {
  const {
    q,
    fromDate,
    toDate,
    createdAtFromDate,
    createdAtToDate,
    sort = "created_at",
    dir = "desc",
    pageSize,
  } = filter;
  const search = (q ?? "").trim();
  return useInfiniteQuery({
    placeholderData: keepPreviousData,
    queryKey: [
      "open-outgoing-invoices-infinite",
      search,
      fromDate ?? "",
      toDate ?? "",
      createdAtFromDate ?? "",
      createdAtToDate ?? "",
      sort,
      dir,
      pageSize,
    ],
    enabled: opts?.enabled ?? true,
    staleTime: STALE,
    initialPageParam: 0,
    getNextPageParam: (_lastPage: InfinitePage<OutgoingInvoice>, allPages) =>
      hasNextInfinitePage(allPages) ? allPages.length : undefined,
    queryFn: async ({ pageParam }): Promise<InfinitePage<OutgoingInvoice>> => {
      const from = pageParam * pageSize;
      const to = from + pageSize - 1;

      // outgoing_invoices has no fts column (unlike invoices/bank_transactions), and the customer
      // name lives on a joined table PostgREST can't OR against a base-table column in one filter —
      // so a search first resolves matching customer ids, then ORs those in alongside a direct
      // invoice_number match. One extra round trip, only when the user has actually typed a query.
      let customerIds: string[] | null = null;
      if (search) {
        const { data, error } = await sb
          .from(TABLE.customers)
          .select("id")
          .ilike("name", `%${search}%`);
        if (error) throw error;
        customerIds = (data ?? []).map((c: { id: string }) => c.id);
      }

      let query = sb
        .from(TABLE.outgoingInvoices)
        .select(`*, ${TABLE.customers}(*)`, { count: "exact" })
        .is("deleted_at", null)
        .eq("status", "open");
      if (search) {
        query =
          customerIds && customerIds.length > 0
            ? query.or(`invoice_number.ilike.%${search}%,customer_id.in.(${customerIds.join(",")})`)
            : query.ilike("invoice_number", `%${search}%`);
      }
      if (fromDate) query = query.gte("invoice_date", fromDate);
      if (toDate) query = query.lte("invoice_date", toDate);
      if (createdAtFromDate) query = query.gte("created_at", createdAtFromDate);
      // Inclusive of the whole end day — created_at is a timestamptz, a bare date bound would cut
      // off at midnight and silently drop everything from later that same day.
      if (createdAtToDate) query = query.lte("created_at", `${createdAtToDate}T23:59:59.999`);

      const ascending = dir === "asc";
      if (sort === "name") {
        // Sorting by an embedded resource's own column — supported directly via foreignTable,
        // not a raw column name on outgoing_invoices itself.
        query = query.order("name", { ascending, foreignTable: "customers", nullsFirst: false });
      } else {
        const column =
          sort === "document_date"
            ? "invoice_date"
            : sort === "amount"
              ? "amount_gross"
              : "created_at";
        query = query.order(column, { ascending, nullsFirst: false });
      }
      const { data, error, count } = await query.order("id", { ascending: true }).range(from, to);
      if (error) throw error;
      return { rows: (data ?? []) as unknown as OutgoingInvoice[], total: count ?? 0 };
    },
  });
}

export function useOutgoingInvoice(id: string) {
  return useQuery({
    queryKey: ["outgoing_invoice", id],
    enabled: !!id,
    staleTime: STALE,
    queryFn: async (): Promise<OutgoingInvoice | null> => {
      const { data, error } = await sb
        .from(TABLE.outgoingInvoices)
        .select(`*, ${TABLE.customers}(*)`)
        .eq("id", id)
        .is("deleted_at", null)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as OutgoingInvoice) ?? null;
    },
  });
}

// Trash (Briefing Screen 18, §3.4): outgoing_invoices already has the deleted_at/deleted_by/
// delete_reason trio (migration 0046) and shows up in v_trash, but had no UI path to actually get
// there. change_history, not a dedicated history table, per the deliberate choice noted above
// insertChangeHistory().
export function useSoftDeleteOutgoingInvoice(invoiceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (reason: string) => {
      const actor = await actorEmail();
      const { error } = await sb
        .from(TABLE.outgoingInvoices)
        .update({
          deleted_at: new Date().toISOString(),
          deleted_by: actor,
          delete_reason: requiredReason(reason),
        })
        .eq("id", invoiceId);
      if (error) throw error;
      await insertChangeHistory(
        "outgoing_invoices",
        invoiceId,
        "deletion",
        reason || "Ausgangsrechnung gelöscht",
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["outgoing_invoices"] });
      qc.invalidateQueries({ queryKey: ["outgoing_invoice", invoiceId] });
    },
  });
}

// --- Outgoing invoice upload (migration 0085) ---------------------------------------------
// LexOffice was removed entirely (migration 0086): this upload flow is now the only way an outgoing invoice gets created.
export function useExtractOutgoingInvoiceFields() {
  return useMutation({
    mutationFn: async (args: {
      filename: string;
      mime: OutgoingInvoiceUploadMime;
      fileBase64: string;
      language?: "de" | "en";
    }) => {
      return extractOutgoingInvoiceFields({ data: args });
    },
  });
}

export function useCreateUploadedOutgoingInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      companyId: string;
      customerId?: string | null;
      newCustomer?: { name: string; address?: string | null } | null;
      voucherNumber: string;
      voucherDate: string;
      dueDate?: string | null;
      amountNet?: number | null;
      amountGross: number;
      vatRate?: number | null;
      currency?: string;
      invoiceId: string;
      filename: string;
      mime: OutgoingInvoiceUploadMime;
      storagePath: string;
      sizeBytes: number;
      checksumSha256: string | null;
    }): Promise<OutgoingInvoice> => {
      return (await createUploadedOutgoingInvoice({ data: args })) as OutgoingInvoice;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["outgoing_invoices"] });
      qc.invalidateQueries({ queryKey: ["customers"] });
    },
  });
}

// Manual status override for an outgoing invoice, via the SECURITY DEFINER RPC (migration 0085) —
// not a direct table update, so the change is always logged to change_history atomically.
export function useSetUploadedOutgoingInvoiceStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { id: string; status: OutgoingVoucherStatus }) => {
      const actor = await actorEmail();
      const { error } = await sb.rpc("set_uploaded_outgoing_invoice_status", {
        p_id: args.id,
        p_status: args.status,
        p_actor: actor,
      });
      if (error) throw error;
    },
    onSuccess: (_data, args) => {
      qc.invalidateQueries({ queryKey: ["outgoing_invoices"] });
      qc.invalidateQueries({ queryKey: ["outgoing_invoice", args.id] });
    },
  });
}

// Short-lived signed URL for an uploaded outgoing invoice's stored file, minted server-side via
// src/lib/api/outgoing-invoice-files.functions.ts — mirrors useInvoiceFileUrl above. Lazy by
// default (enabled: false expected from the caller) so a page full of upload rows doesn't mint a
// signed URL for every row on render; the "view file" button triggers a manual refetch() instead.
export function useOutgoingInvoiceFileUrl(
  outgoingInvoiceId: string,
  opts: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: ["outgoing_invoice_file_url", outgoingInvoiceId],
    enabled: (opts.enabled ?? true) && !!outgoingInvoiceId,
    staleTime: FILE_URL_STALE,
    queryFn: () => getOutgoingInvoiceFileUrl({ data: { outgoingInvoiceId } }),
  });
}
