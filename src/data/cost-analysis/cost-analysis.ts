import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { sb } from "@/data/client";

export type CostAnalysisAmountBasis = "net" | "gross";
export type CostAnalysisSource = "document" | "manual" | "revenue";
export type CostAnalysisGranularity = "day" | "month";

export interface CostAnalysisQueryScope {
  companyCodes: string[] | null;
  propertyCode: string | null;
  categoryId: string | null;
  accountId: string | null;
  fromDate: string | null;
  toDate: string | null;
  basis?: CostAnalysisAmountBasis;
}

export interface CostAnalysisSummaryRow {
  source: CostAnalysisSource;
  categoryId: string | null;
  itemCount: number;
  amount: number;
}

export interface CostAnalysisFlags {
  notBucketedCount: number;
  vatUnresolvedCount: number;
  vatUnresolvedAmount: number;
  costNetUnknownCount: number;
  vatAmountTotal: number;
  vatDeductibleTotal: number;
  vatNondeductibleTotal: number;
  revenueNotBucketedCount: number;
  revenueExcludedByDimensionFilter: number;
  revenueNetUnknownCount: number;
  manualExcludedByAccountFilter: number;
  firstDate: string | null;
  lastDate: string | null;
}

export interface CostAnalysisHistoryRow {
  bucket: string;
  source: CostAnalysisSource;
  categoryId: string | null;
  amount: number;
}

export interface CostAnalysisItemSelection {
  source?: CostAnalysisSource | null;
  categoryIds?: string[] | null;
  uncategorized?: boolean;
  vatUnresolved?: boolean;
  unmatched?: boolean;
}

export interface CostAnalysisItemRow {
  source: CostAnalysisSource;
  documentId: string | null;
  manualBookingSourceId: string | null;
  outgoingInvoiceId: string | null;
  accountingExternalId: string | null;
  outgoingStatus: string | null;
  amount: number;
  categoryId: string | null;
  issuerOrCustomer: string | null;
  invoiceNumber: string | null;
  companyCode: string | null;
  note: string | null;
  bookingDate: string | null;
}

export const COST_ANALYSIS_ITEMS_PAGE_SIZE = 25;

function scopeParams(scope: CostAnalysisQueryScope) {
  return {
    p_company_codes: scope.companyCodes,
    p_property_code: scope.propertyCode,
    p_category_id: scope.categoryId,
    p_account_id: scope.accountId,
    p_from: scope.fromDate,
    p_to: scope.toDate,
    p_basis: scope.basis ?? "net",
  };
}

function scopeKey(scope: CostAnalysisQueryScope) {
  return scopeParams(scope);
}

async function callRpc<Row>(name: string, params: Record<string, unknown>): Promise<Row[]> {
  const { data, error } = await sb.rpc(name, params);
  if (error) throw error;
  return (data ?? []) as Row[];
}

interface SummaryDbRow {
  source: CostAnalysisSource;
  category_id: string | null;
  item_count: number | string;
  amount: number | string | null;
}

interface OverviewDbPayload {
  summary: SummaryDbRow[];
  flags: FlagsDbRow;
  granularity: CostAnalysisGranularity;
  history: HistoryDbRow[];
}

function useCostAnalysisOverview<Selected>(
  scope: CostAnalysisQueryScope,
  select: (payload: OverviewDbPayload) => Selected,
  enabled = true,
) {
  return useQuery({
    placeholderData: keepPreviousData,
    enabled,
    queryKey: ["cost-analysis", "overview", scopeKey(scope)],
    queryFn: async (): Promise<OverviewDbPayload> => {
      const { data, error } = await sb.rpc("cost_analysis_overview", scopeParams(scope));
      if (error) throw error;
      return data as OverviewDbPayload;
    },
    select,
  });
}

export function useCostAnalysisSummary(scope: CostAnalysisQueryScope) {
  return useCostAnalysisOverview(scope, (payload): CostAnalysisSummaryRow[] =>
    payload.summary.map((r) => ({
      source: r.source,
      categoryId: r.category_id,
      itemCount: Number(r.item_count),
      amount: Number(r.amount ?? 0),
    })),
  );
}

interface FlagsDbRow {
  not_bucketed_count: number | string | null;
  vat_unresolved_count: number | string | null;
  vat_unresolved_amount: number | string | null;
  cost_net_unknown_count: number | string | null;
  vat_amount_total: number | string | null;
  vat_deductible_total: number | string | null;
  vat_nondeductible_total: number | string | null;
  revenue_not_bucketed_count: number | string | null;
  revenue_excluded_by_dimension_filter: number | string | null;
  revenue_net_unknown_count: number | string | null;
  manual_excluded_by_account_filter: number | string | null;
  first_date: string | null;
  last_date: string | null;
}

export function useCostAnalysisFlags(scope: CostAnalysisQueryScope) {
  return useCostAnalysisOverview(scope, (payload): CostAnalysisFlags => {
    const r = payload.flags;
    return {
      notBucketedCount: Number(r?.not_bucketed_count ?? 0),
      vatUnresolvedCount: Number(r?.vat_unresolved_count ?? 0),
      vatUnresolvedAmount: Number(r?.vat_unresolved_amount ?? 0),
      costNetUnknownCount: Number(r?.cost_net_unknown_count ?? 0),
      vatAmountTotal: Number(r?.vat_amount_total ?? 0),
      vatDeductibleTotal: Number(r?.vat_deductible_total ?? 0),
      vatNondeductibleTotal: Number(r?.vat_nondeductible_total ?? 0),
      revenueNotBucketedCount: Number(r?.revenue_not_bucketed_count ?? 0),
      revenueExcludedByDimensionFilter: Number(r?.revenue_excluded_by_dimension_filter ?? 0),
      revenueNetUnknownCount: Number(r?.revenue_net_unknown_count ?? 0),
      manualExcludedByAccountFilter: Number(r?.manual_excluded_by_account_filter ?? 0),
      firstDate: r?.first_date ?? null,
      lastDate: r?.last_date ?? null,
    };
  });
}

interface HistoryDbRow {
  bucket: string;
  source: CostAnalysisSource;
  category_id: string | null;
  amount: number | string | null;
}

export function useCostAnalysisHistory(scope: CostAnalysisQueryScope, enabled = true) {
  return useCostAnalysisOverview(
    scope,
    (payload): CostAnalysisHistoryRow[] =>
      payload.history.map((r) => ({
        bucket: r.bucket,
        source: r.source,
        categoryId: r.category_id,
        amount: Number(r.amount ?? 0),
      })),
    enabled,
  );
}

interface ItemDbRow {
  source: CostAnalysisSource;
  document_id: string | null;
  manual_booking_source_id: string | null;
  outgoing_invoice_id: string | null;
  accounting_external_id: string | null;
  outgoing_status: string | null;
  amount: number | string | null;
  category_id: string | null;
  issuer_or_customer: string | null;
  invoice_number: string | null;
  company_code: string | null;
  note: string | null;
  booking_date: string | null;
  total_count: number | string | null;
}

interface ItemsPage {
  rows: CostAnalysisItemRow[];
  totalCount: number;
  offset: number;
}

export function useCostAnalysisItems(
  scope: CostAnalysisQueryScope,
  selection: CostAnalysisItemSelection,
  enabled = true,
) {
  return useInfiniteQuery({
    enabled,
    queryKey: ["cost-analysis", "items", scopeKey(scope), selection],
    initialPageParam: 0,
    getNextPageParam: (last: ItemsPage) => {
      const next = last.offset + last.rows.length;
      return last.rows.length > 0 && next < last.totalCount ? next : undefined;
    },
    queryFn: async ({ pageParam }): Promise<ItemsPage> => {
      const paging = { p_limit: COST_ANALYSIS_ITEMS_PAGE_SIZE, p_offset: pageParam };
      const rows = selection.unmatched
        ? await callRpc<ItemDbRow>("cost_analysis_unmatched_items", {
            ...scopeParams(scope),
            ...paging,
          })
        : await callRpc<ItemDbRow>("cost_analysis_items", {
            ...scopeParams(scope),
            p_source: selection.source ?? null,
            p_category_ids: selection.categoryIds ?? null,
            p_uncategorized: selection.uncategorized ?? false,
            p_vat_unresolved: selection.vatUnresolved ?? false,
            ...paging,
          });
      return {
        offset: pageParam,
        totalCount: Number(rows[0]?.total_count ?? 0),
        rows: rows.map((r) => ({
          source: r.source,
          documentId: r.document_id,
          manualBookingSourceId: r.manual_booking_source_id,
          outgoingInvoiceId: r.outgoing_invoice_id,
          accountingExternalId: r.accounting_external_id,
          outgoingStatus: r.outgoing_status,
          amount: Number(r.amount ?? 0),
          categoryId: r.category_id,
          issuerOrCustomer: r.issuer_or_customer,
          invoiceNumber: r.invoice_number,
          companyCode: r.company_code,
          note: r.note,
          bookingDate: r.booking_date,
        })),
      };
    },
  });
}

export interface CostAnalysisUnmatched {
  count: number;
  amount: number;
}

export function useCostAnalysisUnmatched(scope: CostAnalysisQueryScope, enabled = true) {
  return useQuery({
    placeholderData: keepPreviousData,
    enabled,
    queryKey: ["cost-analysis", "unmatched", scopeKey(scope)],
    queryFn: async (): Promise<CostAnalysisUnmatched> => {
      const rows = await callRpc<{ item_count: number | string; amount: number | string | null }>(
        "cost_analysis_unmatched_summary",
        scopeParams(scope),
      );
      return { count: Number(rows[0]?.item_count ?? 0), amount: Number(rows[0]?.amount ?? 0) };
    },
  });
}
