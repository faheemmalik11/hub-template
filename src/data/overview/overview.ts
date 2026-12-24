import { useQuery, keepPreviousData } from "@tanstack/react-query";

import type { SetupProgress } from "@/lib/checklist-config";
import { PERMISSIONS } from "@/config/permissions";
import { STALE, sb } from "@/data/client";
import { useFeatureGate } from "@/data/use-feature";
import { normalizeWorkflowStatus, todayLocal } from "@/lib/data/format";

export interface OverviewTotals {
  count: number;
  amountGross: number;
}

export interface OverviewDay {
  day: string;
  count: number;
  amountGross: number;
}

interface TotalsRow {
  document_count?: number | null;
  invoice_count?: number | null;
  amount_gross: number | null;
}

interface DayRow extends TotalsRow {
  day: string;
}

async function callRpc<Row>(
  name: string,
  from?: string | null,
  to?: string | null,
): Promise<Row[]> {
  const { data, error } = await sb.rpc(name, { p_from: from ?? null, p_to: to ?? null });
  if (error) throw error;
  return (data ?? []) as Row[];
}

function toTotals(rows: TotalsRow[]): OverviewTotals {
  const row = rows[0];
  return {
    count: Number(row?.document_count ?? row?.invoice_count ?? 0),
    amountGross: Number(row?.amount_gross ?? 0),
  };
}

function toDays(rows: DayRow[]): OverviewDay[] {
  return rows.map((r) => ({
    day: r.day,
    count: Number(r.document_count ?? r.invoice_count ?? 0),
    amountGross: Number(r.amount_gross ?? 0),
  }));
}

export function useOverviewDocumentTotals(from?: string | null, to?: string | null, active = true) {
  return useQuery({
    enabled: active,
    queryKey: ["overview-invoices", "totals", from ?? "", to ?? ""],
    staleTime: STALE,
    placeholderData: keepPreviousData,
    queryFn: async () => toTotals(await callRpc<TotalsRow>("overview_document_totals", from, to)),
  });
}

export function useOverviewDocumentDays(from?: string | null, to?: string | null, active = true) {
  return useQuery({
    enabled: active,
    queryKey: ["overview-invoices", "days", from ?? "", to ?? ""],
    staleTime: STALE,
    placeholderData: keepPreviousData,
    queryFn: async () => toDays(await callRpc<DayRow>("overview_document_totals_by_day", from, to)),
  });
}

export function useOverviewOutgoingTotals(from?: string | null, to?: string | null, active = true) {
  const gated = useFeatureGate(PERMISSIONS.pageOutgoingInvoices);
  return useQuery({
    queryKey: ["outgoing_invoices", "overview-totals", from ?? "", to ?? ""],
    staleTime: STALE,
    enabled: gated && active,
    placeholderData: keepPreviousData,
    queryFn: async () => toTotals(await callRpc<TotalsRow>("overview_outgoing_totals", from, to)),
  });
}

export function useOverviewOutgoingDays(from?: string | null, to?: string | null, active = true) {
  const gated = useFeatureGate(PERMISSIONS.pageOutgoingInvoices);
  return useQuery({
    queryKey: ["outgoing_invoices", "overview-days", from ?? "", to ?? ""],
    staleTime: STALE,
    enabled: gated && active,
    placeholderData: keepPreviousData,
    queryFn: async () => toDays(await callRpc<DayRow>("overview_outgoing_totals_by_day", from, to)),
  });
}

export interface OverviewRanking {
  key: string;
  amountGross: number;
  supplierId: string | null;
}

export interface OverviewRankings {
  rows: OverviewRanking[];
  totalGross: number;
  totalAbsolute: number;
}

interface RankingRow {
  issuer?: string | null;
  company_code?: string | null;
  supplier_id?: string | null;
  amount_gross: number | null;
  total_gross: number | null;
  total_absolute: number | null;
}

async function callRanking(
  name: string,
  from: string | null | undefined,
  to: string | null | undefined,
  limit: number,
): Promise<OverviewRankings> {
  const { data, error } = await sb.rpc(name, {
    p_from: from ?? null,
    p_to: to ?? null,
    p_limit: limit,
  });
  if (error) throw error;
  const rows = (data ?? []) as RankingRow[];
  return {
    rows: rows.map((r) => ({
      key: r.issuer ?? r.company_code ?? "",
      amountGross: Number(r.amount_gross ?? 0),
      supplierId: r.supplier_id ?? null,
    })),
    totalGross: Number(rows[0]?.total_gross ?? 0),
    totalAbsolute: Number(rows[0]?.total_absolute ?? 0),
  };
}

export function useOverviewTopIssuers(from?: string | null, to?: string | null, limit = 5) {
  return useQuery({
    queryKey: ["overview-invoices", "top-issuers", from ?? "", to ?? "", limit],
    staleTime: STALE,
    placeholderData: keepPreviousData,
    queryFn: () => callRanking("overview_top_issuers", from, to, limit),
  });
}

export function useOverviewTopCompanies(from?: string | null, to?: string | null, limit = 5) {
  return useQuery({
    queryKey: ["overview-invoices", "top-companies", from ?? "", to ?? "", limit],
    staleTime: STALE,
    placeholderData: keepPreviousData,
    queryFn: () => callRanking("overview_top_companies", from, to, limit),
  });
}

export function useOverviewWorkflowCounts(from?: string | null, to?: string | null) {
  return useQuery({
    queryKey: ["overview-invoices", "workflow-counts", from ?? "", to ?? ""],
    staleTime: STALE,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Record<string, number>> => {
      const rows = await callRpc<{ workflow_status: string | null; document_count: number }>(
        "overview_workflow_counts",
        from,
        to,
      );
      const counts: Record<string, number> = {};
      for (const row of rows) {
        const key = normalizeWorkflowStatus(row.workflow_status) ?? "received";
        counts[key] = (counts[key] ?? 0) + Number(row.document_count);
      }
      return counts;
    },
  });
}

export interface OverviewOpenItems {
  openCount: number;
  restTotal: number;
  overdueCount: number;
  dueTodayCount: number;
  dueWithinThreeDaysCount: number;
  cashDiscountClosingCount: number;
  cashDiscountClosingTotal: number;
  blockedCount: number;
}

export function useOverviewOpenItems() {
  const today = todayLocal();
  return useQuery({
    queryKey: ["open_items", "overview", today],
    staleTime: STALE,
    queryFn: async (): Promise<OverviewOpenItems> => {
      const { data, error } = await sb.rpc("overview_open_items", { p_today: today });
      if (error) throw error;
      const row = ((data ?? []) as Record<string, number | null>[])[0] ?? {};
      return {
        openCount: Number(row.open_count ?? 0),
        restTotal: Number(row.rest_total ?? 0),
        overdueCount: Number(row.overdue_count ?? 0),
        dueTodayCount: Number(row.due_today_count ?? 0),
        dueWithinThreeDaysCount: Number(row.due_within_3_days_count ?? 0),
        cashDiscountClosingCount: Number(row.cash_discount_closing_count ?? 0),
        cashDiscountClosingTotal: Number(row.cash_discount_closing_total ?? 0),
        blockedCount: Number(row.blocked_count ?? 0),
      };
    },
  });
}

export interface OverviewBreakdownRow {
  status: string | null;
  isInvoice: boolean | null;
  intakeChannel: string | null;
  documentCount: number;
}

export function useOverviewDocumentBreakdown(from?: string | null, to?: string | null) {
  return useQuery({
    queryKey: ["overview-invoices", "breakdown", from ?? "", to ?? ""],
    staleTime: STALE,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<OverviewBreakdownRow[]> => {
      const rows = await callRpc<{
        status: string | null;
        is_invoice: boolean | null;
        intake_channel: string | null;
        document_count: number;
      }>("overview_document_breakdown", from, to);
      return rows.map((r) => ({
        status: r.status,
        isInvoice: r.is_invoice,
        intakeChannel: r.intake_channel,
        documentCount: Number(r.document_count),
      }));
    },
  });
}

export function useOverviewProcessingLogCounts(from?: string | null, to?: string | null) {
  return useQuery({
    queryKey: ["verarbeitungs_log_status_counts", "overview", from ?? "", to ?? ""],
    staleTime: STALE,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Record<string, number>> => {
      const rows = await callRpc<{ status: string; entry_count: number }>(
        "overview_processing_log_counts",
        from,
        to,
      );
      return Object.fromEntries(rows.map((r) => [r.status, Number(r.entry_count)]));
    },
  });
}

export function useOverviewOverdueOutgoingCount() {
  const enabled = useFeatureGate(PERMISSIONS.pageOutgoingInvoices);
  const today = todayLocal();
  return useQuery({
    queryKey: ["outgoing_invoices", "overview-overdue", today],
    staleTime: STALE,
    enabled,
    queryFn: async (): Promise<number> => {
      const { data, error } = await sb.rpc("overview_overdue_outgoing_count", { p_today: today });
      if (error) throw error;
      return Number(data ?? 0);
    },
  });
}

export function useOverviewGrossProfit(from?: string | null, to?: string | null, active = true) {
  return useQuery({
    queryKey: ["overview-invoices", "gross-profit", from ?? "", to ?? ""],
    staleTime: STALE,
    enabled: active,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<number> => {
      const { data, error } = await sb.rpc("overview_gross_profit", {
        p_from: from ?? null,
        p_to: to ?? null,
      });
      if (error) throw error;
      return Number(data ?? 0);
    },
  });
}

export function useSetupProgress() {
  return useQuery({
    queryKey: ["setup-progress"],
    staleTime: STALE,
    queryFn: async (): Promise<SetupProgress> => {
      const { data, error } = await sb.rpc("setup_progress");
      if (error) throw error;
      const row = ((data ?? []) as Record<string, number | boolean | null>[])[0] ?? {};
      return {
        bankLiveCount: Number(row.bank_live_count ?? 0),
        bankBrokenCount: Number(row.bank_broken_count ?? 0),
        bankHasWorkingConnection: Boolean(row.bank_has_working_connection),
        companyCount: Number(row.company_count ?? 0),
        propertyCount: Number(row.property_count ?? 0),
        handoverCoveredCompanyCount: Number(row.handover_covered_company_count ?? 0),
        filingMissingCompanyCount: Number(row.filing_missing_company_count ?? 0),
      };
    },
  });
}
