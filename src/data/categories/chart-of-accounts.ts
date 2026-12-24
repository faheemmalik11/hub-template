import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { TABLE } from "@/config/tables";
import { STALE, actorEmail, insertChangeHistory, sb } from "@/data/client";
import { fetchAllRows, invalidateRuleState } from "@/data/shared";
import type { CostAnalysisAccountMapping } from "@/lib/data/types";
import {
  ChartImportYearError,
  DuplicateChartAccountError,
  chartAccountsSearchFilter,
  planChartImport,
  type ChartAccountInput,
  type ChartDirection,
  type ExistingChartAccount,
} from "./chart-of-accounts-plan";

const UNIQUE_VIOLATION = "23505";
const INSERT_CHUNK = 200;
const UPDATE_PARALLEL = 10;

function invalidateChartAccounts(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ["category_account_mapping"] });
  invalidateRuleState(qc);
}

const isUniqueViolation = (error: unknown) =>
  (error as { code?: string } | null)?.code === UNIQUE_VIOLATION;

export function useChartAccountsPage(args: {
  companyId: string | null;
  fiscalYear: number;
  search: string;
  matchingCategoryIds: string[];
  page: number;
  pageSize: number;
}) {
  const filter = chartAccountsSearchFilter(args.search, args.matchingCategoryIds);
  return useQuery({
    queryKey: [
      "category_account_mapping",
      "chart",
      args.companyId,
      args.fiscalYear,
      filter,
      args.page,
      args.pageSize,
    ],
    staleTime: STALE,
    enabled: !!args.companyId,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<{ rows: CostAnalysisAccountMapping[]; total: number }> => {
      const from = (args.page - 1) * args.pageSize;
      let query = sb
        .from(TABLE.categoryAccountMapping)
        .select("*", { count: "exact" })
        .eq("company_id", args.companyId)
        .eq("fiscal_year", args.fiscalYear)
        .eq("is_active", true);
      if (filter) query = query.or(filter);
      const { data, error, count } = await query
        .order("account_number", { ascending: true })
        .order("id", { ascending: true })
        .range(from, from + args.pageSize - 1);
      if (error) throw error;
      return { rows: (data ?? []) as CostAnalysisAccountMapping[], total: count ?? 0 };
    },
  });
}

async function accountIsTaken(args: {
  companyId: string;
  fiscalYear: number;
  accountNumber: string;
  direction: ChartDirection;
  exceptId?: string;
}): Promise<boolean> {
  let query = sb
    .from(TABLE.categoryAccountMapping)
    .select("id")
    .eq("company_id", args.companyId)
    .eq("fiscal_year", args.fiscalYear)
    .eq("account_number", args.accountNumber)
    .eq("direction", args.direction)
    .eq("is_active", true);
  if (args.exceptId) query = query.neq("id", args.exceptId);
  const { data, error } = await query.limit(1);
  if (error) throw error;
  return (data ?? []).length > 0;
}

export function useCreateChartAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { companyId: string; fiscalYear: number; row: ChartAccountInput }) => {
      const accountNumber = args.row.account_number.trim();
      const taken = await accountIsTaken({
        companyId: args.companyId,
        fiscalYear: args.fiscalYear,
        accountNumber,
        direction: args.row.direction,
      });
      if (taken) throw new DuplicateChartAccountError(accountNumber);
      const { error } = await sb.from(TABLE.categoryAccountMapping).insert({
        company_id: args.companyId,
        fiscal_year: args.fiscalYear,
        account_number: accountNumber,
        account_name: args.row.account_name ?? null,
        category_id: args.row.category_id,
        direction: args.row.direction,
        note: args.row.note ?? null,
      });
      if (isUniqueViolation(error)) throw new DuplicateChartAccountError(accountNumber);
      if (error) throw error;
    },
    onSuccess: () => invalidateChartAccounts(qc),
  });
}

export function useUpdateChartAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      id: string;
      companyId: string;
      fiscalYear: number;
      row: ChartAccountInput;
    }) => {
      const accountNumber = args.row.account_number.trim();
      const taken = await accountIsTaken({
        companyId: args.companyId,
        fiscalYear: args.fiscalYear,
        accountNumber,
        direction: args.row.direction,
        exceptId: args.id,
      });
      if (taken) throw new DuplicateChartAccountError(accountNumber);

      const { data: before, error: fetchError } = await sb
        .from(TABLE.categoryAccountMapping)
        .select("account_number, category_id")
        .eq("id", args.id)
        .single();
      if (fetchError) throw fetchError;

      const { error } = await sb
        .from(TABLE.categoryAccountMapping)
        .update({
          account_number: accountNumber,
          category_id: args.row.category_id,
          direction: args.row.direction,
          note: args.row.note ?? null,
          confirmed_at: null,
          confirmed_by: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", args.id);
      if (isUniqueViolation(error)) throw new DuplicateChartAccountError(accountNumber);
      if (error) throw error;

      const previous = before as { account_number: string; category_id: string | null };
      try {
        await insertChangeHistory(
          TABLE.categoryAccountMapping,
          args.id,
          "account_mapping_changed",
          `Konto geändert von ${previous.account_number} auf ${accountNumber}`,
          {
            from_account_number: previous.account_number,
            from_category_id: previous.category_id,
            to_account_number: accountNumber,
            to_category_id: args.row.category_id,
            actor: await actorEmail(),
          },
        );
      } catch (e) {
        console.warn("change_history entry for category_account_mapping failed", e);
      }
    },
    onSuccess: () => invalidateChartAccounts(qc),
  });
}

async function importOneYear(companyId: string, fiscalYear: number, rows: ChartAccountInput[]) {
  const existing = await fetchAllRows<ExistingChartAccount>((from, to, withCount) =>
    sb
      .from(TABLE.categoryAccountMapping)
      .select("id, account_number, direction", withCount ? { count: "exact" } : undefined)
      .eq("company_id", companyId)
      .eq("fiscal_year", fiscalYear)
      .eq("is_active", true)
      .order("id", { ascending: true })
      .range(from, to),
  );
  const plan = planChartImport(existing, rows);
  const stamp = new Date().toISOString();

  for (let i = 0; i < plan.inserts.length; i += INSERT_CHUNK) {
    const { error } = await sb.from(TABLE.categoryAccountMapping).insert(
      plan.inserts.slice(i, i + INSERT_CHUNK).map((r) => ({
        company_id: companyId,
        fiscal_year: fiscalYear,
        account_number: r.account_number,
        account_name: r.account_name ?? null,
        category_id: r.category_id,
        direction: r.direction,
        note: r.note ?? null,
      })),
    );
    if (error) throw error;
  }

  for (let i = 0; i < plan.updates.length; i += UPDATE_PARALLEL) {
    const results = await Promise.all(
      plan.updates.slice(i, i + UPDATE_PARALLEL).map(({ id, row }) =>
        sb
          .from(TABLE.categoryAccountMapping)
          .update({
            category_id: row.category_id,
            account_name: row.account_name ?? null,
            note: row.note ?? null,
            confirmed_at: null,
            confirmed_by: null,
            updated_at: stamp,
          })
          .eq("id", id),
      ),
    );
    const failed = results.find((r) => r.error);
    if (failed) throw failed.error;
  }
}

export function useImportChartOfAccountsByYear() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      companyId: string;
      fiscalYears: number[];
      rows: ChartAccountInput[];
    }) => {
      for (const year of args.fiscalYears) {
        try {
          await importOneYear(args.companyId, year, args.rows);
        } catch (reason) {
          throw new ChartImportYearError(year, reason);
        }
      }
    },
    onSuccess: () => invalidateChartAccounts(qc),
  });
}
