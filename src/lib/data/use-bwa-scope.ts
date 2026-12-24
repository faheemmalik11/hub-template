import { useMemo } from "react";

import { PERMISSIONS } from "@/config/permissions";
import { useTranslation } from "@/lib/i18n";
import {
  COST_ANALYSIS_ITEMS_PAGE_SIZE,
  useCostAnalysisCategories,
  useCostAnalysisFlags,
  useCostAnalysisItems,
  useCostAnalysisSummary,
  useCostAnalysisUnmatched,
  useFeature,
  type CostAnalysisAmountBasis,
  type CostAnalysisItemRow,
  type CostAnalysisItemSelection,
  type CostAnalysisSummaryRow,
} from "@/data";
import {
  computeCostAnalysisSkeleton,
  type CostAnalysisLineInput,
  type CostAnalysisSkeletonComputed,
} from "@/lib/data/bwa-skeleton";
import type { CostAnalysisCategory, OutgoingInvoiceStatus } from "@/lib/data/types";

export type { CostAnalysisAmountBasis };

export function coarseCategoryCode(
  categoryId: string | null,
  categoriesById: Map<string, CostAnalysisCategory>,
): string | null {
  if (!categoryId) return null;
  const cat = categoriesById.get(categoryId);
  if (!cat) return null;
  if (!cat.parent_id) return cat.code;
  return categoriesById.get(cat.parent_id)?.code ?? cat.code;
}

export interface CostAnalysisScopeItem {
  documentId?: string;
  manualBookingSourceId?: string;
  outgoingInvoiceId?: string;
  lexofficeVoucherId?: string | null;
  lexofficeStatus?: OutgoingInvoiceStatus;
  amount: number;
  categoryId: string | null;
  label: string;
  date: string | null;
}

export interface CostAnalysisScopeFilter {
  companyCodes: string[] | null;
  propertyCode: string | null;
  categoryId: string | null;
  accountId: string | null;
  fromDate: string | null;
  toDate: string | null;
  basis?: CostAnalysisAmountBasis;
}

export const COSTANALYSIS_SCOPE_ALL: CostAnalysisScopeFilter = {
  companyCodes: null,
  propertyCode: null,
  categoryId: null,
  accountId: null,
  fromDate: null,
  toDate: null,
};

export interface CostAnalysisScopeResult {
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => void;
  summaryRows: CostAnalysisSummaryRow[];
  itemCount: number;
  firstDate: string | null;
  lastDate: string | null;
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
  revenueSuppressedByFilter: boolean;
  unmatchedEnabled: boolean;
  unmatchedCount: number;
  unmatchedAmount: number;
  computed: CostAnalysisSkeletonComputed;
  rowByKey: Map<string, CostAnalysisSkeletonComputed["rows"][number]>;
  categoriesById: Map<string, CostAnalysisCategory>;
}

const NO_SUMMARY_ROWS: CostAnalysisSummaryRow[] = [];

export function useCostAnalysisScope(filter: CostAnalysisScopeFilter): CostAnalysisScopeResult {
  const categoriesQ = useCostAnalysisCategories();
  const summaryQ = useCostAnalysisSummary(filter);
  const flagsQ = useCostAnalysisFlags(filter);
  const unmatchedEnabled = useFeature(PERMISSIONS.reportsUnmatchedReceiptsWarning);
  const unmatchedQ = useCostAnalysisUnmatched(filter, unmatchedEnabled);

  const categoriesById = useMemo(
    () => new Map((categoriesQ.data ?? []).map((c) => [c.id, c])),
    [categoriesQ.data],
  );
  const summaryRows = summaryQ.data ?? NO_SUMMARY_ROWS;
  const flags = flagsQ.data;

  const itemCount = useMemo(() => summaryRows.reduce((n, r) => n + r.itemCount, 0), [summaryRows]);

  const computed = useMemo(() => {
    const input: CostAnalysisLineInput[] = summaryRows.map((r) => ({
      categoryCode:
        r.source === "revenue" ? "REVENUE" : coarseCategoryCode(r.categoryId, categoriesById),
      amount: r.amount,
    }));
    return computeCostAnalysisSkeleton(input);
  }, [summaryRows, categoriesById]);

  const rowByKey = useMemo(() => new Map(computed.rows.map((r) => [r.key, r])), [computed.rows]);

  const allQueries = [categoriesQ, summaryQ, flagsQ];
  const isLoading = allQueries.some((q) => q.isLoading);
  const isError = allQueries.some((q) => q.isError);
  const error = allQueries.find((q) => q.isError)?.error ?? null;
  const refetch = () => {
    for (const q of allQueries) void q.refetch();
  };

  const revenueExcludedByDimensionFilter = flags?.revenueExcludedByDimensionFilter ?? 0;

  return {
    isLoading,
    isError,
    error,
    refetch,
    summaryRows,
    itemCount,
    firstDate: flags?.firstDate ?? null,
    lastDate: flags?.lastDate ?? null,
    notBucketedCount: flags?.notBucketedCount ?? 0,
    vatUnresolvedCount: flags?.vatUnresolvedCount ?? 0,
    vatUnresolvedAmount: flags?.vatUnresolvedAmount ?? 0,
    costNetUnknownCount: flags?.costNetUnknownCount ?? 0,
    vatAmountTotal: flags?.vatAmountTotal ?? 0,
    vatDeductibleTotal: flags?.vatDeductibleTotal ?? 0,
    vatNondeductibleTotal: flags?.vatNondeductibleTotal ?? 0,
    revenueNotBucketedCount: flags?.revenueNotBucketedCount ?? 0,
    revenueExcludedByDimensionFilter,
    revenueNetUnknownCount: flags?.revenueNetUnknownCount ?? 0,
    manualExcludedByAccountFilter: flags?.manualExcludedByAccountFilter ?? 0,
    revenueSuppressedByFilter: revenueExcludedByDimensionFilter > 0,
    unmatchedEnabled,
    unmatchedCount: unmatchedQ.data?.count ?? 0,
    unmatchedAmount: unmatchedQ.data?.amount ?? 0,
    computed,
    rowByKey,
    categoriesById,
  };
}

function toScopeItem(row: CostAnalysisItemRow, manualBookingLabel: string): CostAnalysisScopeItem {
  const base = { amount: row.amount, categoryId: row.categoryId, date: row.bookingDate };
  if (row.source === "manual") {
    return {
      ...base,
      manualBookingSourceId: row.manualBookingSourceId ?? undefined,
      label: [row.companyCode, row.note ?? manualBookingLabel].filter(Boolean).join(" · "),
    };
  }
  if (row.source === "revenue") {
    return {
      ...base,
      outgoingInvoiceId: row.outgoingInvoiceId ?? undefined,
      lexofficeVoucherId: row.accountingExternalId,
      lexofficeStatus: (row.outgoingStatus ?? undefined) as OutgoingInvoiceStatus | undefined,
      label: row.issuerOrCustomer ?? row.invoiceNumber ?? "—",
    };
  }
  return {
    ...base,
    documentId: row.documentId ?? undefined,
    label: row.issuerOrCustomer ?? row.invoiceNumber ?? "—",
  };
}

export interface CostAnalysisLineItemsRequest {
  scope: CostAnalysisScopeFilter;
  selection: CostAnalysisItemSelection;
}

export function useCostAnalysisLineItems(request: CostAnalysisLineItemsRequest, enabled = true) {
  const { t } = useTranslation();
  const query = useCostAnalysisItems(request.scope, request.selection, enabled);
  const manualBookingLabel = t("reports.manualBooking");
  const items = useMemo(
    () =>
      (query.data?.pages ?? []).flatMap((page) =>
        page.rows.map((row) => toScopeItem(row, manualBookingLabel)),
      ),
    [query.data, manualBookingLabel],
  );
  const totalCount = query.data?.pages[0]?.totalCount ?? 0;
  return {
    items,
    totalCount,
    pageSize: COST_ANALYSIS_ITEMS_PAGE_SIZE,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: () => void query.refetch(),
    hasMore: !!query.hasNextPage,
    isFetchingMore: query.isFetchingNextPage,
    fetchMore: () => {
      if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
    },
  };
}
