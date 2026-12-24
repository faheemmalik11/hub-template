import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { EDGE_FUNCTION } from "@/config/edge-functions";
import { TABLE } from "@/config/tables";
import { SINGLETON_ROW_ID, STALE, actorEmail, insertChangeHistory, sb } from "@/data/client";
import { fetchAllRows, invalidateMatchState, requiredReason } from "@/data/shared";
import { invalidateRuleState } from "@/data/shared";
import { extractChartOfAccounts } from "@/lib/api/chart-of-accounts-extraction.functions";
import { edgeFunctionErrorText } from "@/lib/data/format";
import type {
  AccountMappingHistoryEntry,
  CostAnalysisAccountMapping,
  CostAnalysisCategory,
  DocumentUnderPreviousAccount,
  RuleSuggestion,
} from "@/lib/data/types";
import type { AssignmentRuleInput } from "@/data/rules";
import { planCategoryImport, type ExistingCategoryAccount } from "./chart-of-accounts-plan";

// ---- Category taxonomy, account mapping & rule suggestions (migration 0030) ----

function invalidateCategoryState(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ["bwa_categories"] });
  qc.invalidateQueries({ queryKey: ["category_account_mapping"] });
  qc.invalidateQueries({ queryKey: ["rule_suggestions"] });
  // A category's name/active state can change what the rule engine's preview counts show.
  invalidateRuleState(qc);
}

function invalidateAccountMappingHistory(qc: ReturnType<typeof useQueryClient>, mappingId: string) {
  qc.invalidateQueries({ queryKey: ["category_account_mapping_history", mappingId] });
}

// Best-effort on purpose, same as every other insertChangeHistory call site in this codebase (see
// src/data/folders/folders.ts's logChannelChange): the mapping write has already committed by the
// time this runs, and a logging hiccup must never turn a successful save into a reported failure.
async function logAccountMappingChange(
  recordId: string,
  type: string,
  text: string | null,
  data: Record<string, unknown> | null = null,
) {
  try {
    await insertChangeHistory(TABLE.categoryAccountMapping, recordId, type, text, data);
  } catch (e) {
    console.warn("change_history entry for category_account_mapping failed", e);
  }
}

// Small (~87 rows) and changed rarely, so one query backs every consumer.
export function useCostAnalysisCategories() {
  return useQuery({
    queryKey: ["bwa_categories"],
    staleTime: STALE,
    queryFn: async (): Promise<CostAnalysisCategory[]> => {
      const { data, error } = await sb
        .from(TABLE.categories)
        .select("*")
        .is("deleted_at", null)
        // The user's own drag order (migration 0076) wins; name only breaks ties, so two rows
        // that were never dragged still come back in a stable, readable order.
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as CostAnalysisCategory[];
    },
  });
}

export type CostAnalysisCategoryInput = {
  code: string;
  name: string;
  name_en: string;
  parent_id?: string | null;
  report_block: CostAnalysisCategory["report_block"];
  report_line: string;
  direction: CostAnalysisCategory["direction"];
  note?: string | null;
  lexware_category_id?: string | null;
};

export function useCreateCostAnalysisCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CostAnalysisCategoryInput): Promise<CostAnalysisCategory> => {
      const actor = await actorEmail();
      const { data, error } = await sb
        .from(TABLE.categories)
        .insert({ ...input, created_by: actor })
        .select("*")
        .single();
      if (error) throw error;
      return data as CostAnalysisCategory;
    },
    onSuccess: () => invalidateCategoryState(qc),
  });
}

export function useUpdateCostAnalysisCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { id: string; changes: Partial<CostAnalysisCategoryInput> }) => {
      const { error } = await sb
        .from(TABLE.categories)
        .update({ ...args.changes, updated_at: new Date().toISOString() })
        .eq("id", args.id);
      if (error) throw error;
    },
    onSuccess: () => invalidateCategoryState(qc),
  });
}

export interface LexofficeCategoryOption {
  id: string;
  name: string;
}

/** Lexware's own posting categories, read live so the dropdown always matches what Lexware has
 *  today. Enabled only once the Lexware document-sync feature is live for this person. */
export function useLexofficeCategories(enabled: boolean) {
  return useQuery({
    queryKey: ["lexoffice-categories"],
    enabled,
    staleTime: 60_000,
    retry: false,
    queryFn: async (): Promise<LexofficeCategoryOption[]> => {
      const { data, error } = await sb.functions.invoke(EDGE_FUNCTION.lexofficeCategories);
      if (error) throw new Error(await edgeFunctionErrorText(error));
      if (data?.error) throw new Error(String(data.error));
      return (data?.categories ?? []) as LexofficeCategoryOption[];
    },
  });
}

// Soft delete only: "every category remains changeable and deletable at any time" (briefing), but
// a rule or receipt that already references this category must keep resolving its name.
export function useSoftDeleteCostAnalysisCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { id: string; reason: string }) => {
      const actor = await actorEmail();
      const { error } = await sb
        .from(TABLE.categories)
        .update({
          deleted_at: new Date().toISOString(),
          deleted_by: actor,
          delete_reason: requiredReason(args.reason),
          is_active: false,
        })
        .eq("id", args.id);
      if (error) throw error;
    },
    onSuccess: () => invalidateCategoryState(qc),
  });
}

/**
 * Persist a drag-and-drop reorder. Takes the ids of ONE level (either the parents of a tab, or
 * the children of a single parent) in their new visual order, and rewrites sort_order to match.
 *
 * Renumbered from scratch in steps of 10 rather than patched: recomputing is one predictable
 * write per row and cannot leave two siblings sharing a position, which is what would make the
 * order jump around on the next render. Steps of 10 keep room to insert without renumbering.
 */
export function useReorderCostAnalysisCategories() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (orderedIds: string[]) => {
      const stamp = new Date().toISOString();
      // Sequential rather than parallel: a level holds at most a few dozen rows, and PostgREST
      // gives clearer errors than a burst of concurrent PATCHes if one row is rejected.
      for (let i = 0; i < orderedIds.length; i++) {
        const { error } = await sb
          .from(TABLE.categories)
          .update({ sort_order: (i + 1) * 10, updated_at: stamp })
          .eq("id", orderedIds[i]);
        if (error) throw error;
      }
    },
    onSuccess: () => invalidateCategoryState(qc),
  });
}

// The ongoing mapping (no fiscal year) is one account per category; a fiscal year, when given, picks that year's chart.
export function useCostAnalysisAccountMapping(companyId: string | null, fiscalYear?: number) {
  return useQuery({
    queryKey: ["category_account_mapping", companyId, fiscalYear ?? "ongoing"],
    staleTime: STALE,
    enabled: !!companyId,
    queryFn: async (): Promise<CostAnalysisAccountMapping[]> => {
      const base = sb
        .from(TABLE.categoryAccountMapping)
        .select("*")
        .eq("company_id", companyId)
        .eq("is_active", true);
      const { data, error } = await (
        fiscalYear === undefined ? base.is("fiscal_year", null) : base.eq("fiscal_year", fiscalYear)
      ).order("account_number", { ascending: true });
      if (error) throw error;
      return (data ?? []) as CostAnalysisAccountMapping[];
    },
  });
}

export type CostAnalysisAccountMappingRow = {
  account_number: string;
  account_name?: string | null;
  category_id: string;
  direction: "incoming" | "outgoing";
  note?: string | null;
};

// Imports a parsed chart-of-accounts file as a batch upsert, scoped to one company. The caller is
// expected to have already shown a preview (which rows are new vs. changed vs. unchanged) — this
// mutation just commits it, matching the same preview-before-apply pattern already used for
// assignment rules. A freshly imported row starts unconfirmed, same as a manually entered one --
// an AI match is a suggestion, not a bookkeeper's sign-off.
export function useImportCostAnalysisAccountMapping() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { companyId: string; rows: CostAnalysisAccountMappingRow[] }) => {
      const existing = await fetchAllRows<ExistingCategoryAccount>((from, to, withCount) =>
        sb
          .from(TABLE.categoryAccountMapping)
          .select("id, category_id, direction", withCount ? { count: "exact" } : undefined)
          .eq("company_id", args.companyId)
          .is("fiscal_year", null)
          .eq("is_active", true)
          .order("id", { ascending: true })
          .range(from, to),
      );
      const plan = planCategoryImport(existing, args.rows);
      const stamp = new Date().toISOString();
      if (plan.inserts.length > 0) {
        const { error } = await sb.from(TABLE.categoryAccountMapping).insert(
          plan.inserts.map((r) => ({
            category_id: r.category_id,
            company_id: args.companyId,
            account_number: r.account_number,
            account_name: r.account_name ?? null,
            direction: r.direction,
            note: r.note ?? null,
          })),
        );
        if (error) throw error;
      }
      for (const { id, row } of plan.updates) {
        const { error } = await sb
          .from(TABLE.categoryAccountMapping)
          .update({
            account_number: row.account_number,
            account_name: row.account_name ?? null,
            note: row.note ?? null,
            confirmed_at: null,
            confirmed_by: null,
            updated_at: stamp,
          })
          .eq("id", id);
        if (error) throw error;
      }
    },
    onSuccess: () => invalidateCategoryState(qc),
  });
}

// Manual edit from the account-mapping screen -- changing the account clears any earlier
// confirmation, since a bookkeeper confirmed the OLD account, not whatever replaces it.
export function useUpdateAccountMapping() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      id: string;
      account_number: string;
      account_name: string | null;
      note: string | null;
    }) => {
      const { data: before, error: fetchError } = await sb
        .from(TABLE.categoryAccountMapping)
        .select("account_number, account_name, note")
        .eq("id", args.id)
        .single();
      if (fetchError) throw fetchError;

      const { error } = await sb
        .from(TABLE.categoryAccountMapping)
        .update({
          account_number: args.account_number,
          account_name: args.account_name,
          note: args.note,
          confirmed_at: null,
          confirmed_by: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", args.id);
      if (error) throw error;

      const previous = before as { account_number: string; account_name: string | null };
      await logAccountMappingChange(
        args.id,
        "account_mapping_changed",
        `Konto geändert von ${previous.account_number} auf ${args.account_number}`,
        {
          from_account_number: previous.account_number,
          from_account_name: previous.account_name,
          to_account_number: args.account_number,
          to_account_name: args.account_name,
          note: args.note,
        },
      );
    },
    onSuccess: (_result, args) => {
      invalidateCategoryState(qc);
      invalidateAccountMappingHistory(qc, args.id);
    },
  });
}

export function useSetAccountMappingConfirmed() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { id: string; confirmed: boolean }) => {
      const actor = args.confirmed ? await actorEmail() : null;
      const { error } = await sb
        .from(TABLE.categoryAccountMapping)
        .update({
          confirmed_at: args.confirmed ? new Date().toISOString() : null,
          confirmed_by: actor,
        })
        .eq("id", args.id);
      if (error) throw error;

      await logAccountMappingChange(
        args.id,
        args.confirmed ? "account_mapping_confirmed" : "account_mapping_unconfirmed",
        args.confirmed ? "Kontozuordnung bestätigt" : "Bestätigung zurückgenommen",
        { confirmed: args.confirmed, confirmed_by: actor },
      );
    },
    onSuccess: (_result, args) => {
      invalidateCategoryState(qc);
      invalidateAccountMappingHistory(qc, args.id);
    },
  });
}

/**
 * The trail for one mapping row: every account change and confirm/unconfirm toggle, newest first.
 * A row that has never changed since the confirmed-tracking migration simply has no entries yet.
 */
export function useAccountMappingHistory(mappingId: string | null) {
  return useQuery({
    queryKey: ["category_account_mapping_history", mappingId],
    staleTime: STALE,
    enabled: !!mappingId,
    queryFn: async (): Promise<AccountMappingHistoryEntry[]> => {
      const { data, error } = await sb
        .from(TABLE.changeHistory)
        .select("id, type, text, actor, at")
        .eq("table_name", TABLE.categoryAccountMapping)
        .eq("record_id", mappingId)
        .order("at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as AccountMappingHistoryEntry[];
    },
  });
}

/**
 * Which documents were booked under a category while a given account was in effect.
 *
 * `documents.accounting_external_id` is the Lexware voucher id; the table carries no column
 * marking when it was written. `lexoffice_sync_requested_at` is set in the same round trip that
 * creates the voucher and, unlike `updated_at`, is never touched for an unrelated reason
 * afterwards, so it is the closest thing this schema has to that moment -- verified against live
 * data, every document and outgoing invoice with an `accounting_external_id` also carries it.
 */
export function useDocumentsUnderAccount(args: {
  categoryId: string | null;
  from: string | null;
  to: string | null;
}) {
  return useQuery({
    queryKey: ["category_account_mapping_documents", args.categoryId, args.from, args.to],
    staleTime: STALE,
    enabled: !!args.categoryId,
    queryFn: async (): Promise<DocumentUnderPreviousAccount[]> => {
      let query = sb
        .from(TABLE.documents)
        .select(
          "id, issuer, invoice_number, amount_gross, accounting_external_id, lexoffice_sync_requested_at",
        )
        .eq("category_id", args.categoryId)
        .not("accounting_external_id", "is", null)
        .order("lexoffice_sync_requested_at", { ascending: false });
      if (args.from) query = query.gte("lexoffice_sync_requested_at", args.from);
      if (args.to) query = query.lt("lexoffice_sync_requested_at", args.to);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as DocumentUnderPreviousAccount[];
    },
  });
}

// AI extraction for the "Mit KI importieren" flow: a tax advisor's chart-of-accounts file
// (CSV/Excel parsed to text client-side, or PDF/image sent as a file) comes back as rows the user
// still reviews in a preview before anything is written — the write itself reuses
// useImportBwaAccountMapping above, same mutation the manual import used to use.
export function useExtractChartOfAccounts() {
  return useMutation({
    mutationFn: (
      args:
        | {
            mode: "file";
            filename: string;
            mime: "application/pdf" | "image/jpeg" | "image/png";
            fileBase64: string;
          }
        | { mode: "text"; filename: string; textContent: string },
    ) => extractChartOfAccounts({ data: args }),
  });
}

export function useSuggestAssignmentRules() {
  return useQuery({
    queryKey: ["rule_suggestions"],
    staleTime: STALE,
    queryFn: async (): Promise<RuleSuggestion[]> => {
      const { data, error } = await sb.rpc("suggest_assignment_rules");
      if (error) throw error;
      return (data ?? []) as RuleSuggestion[];
    },
  });
}

// Confirms a batch of suggestions as real rules, one create per suggestion (each still goes
// through the same assignment_rules insert everything else uses, so a duplicate-scope conflict on
// one row surfaces clearly rather than silently skipping).
export function useBulkCreateAssignmentRules() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      inputs: AssignmentRuleInput[],
    ): Promise<{ created: number; failed: number; succeededSupplierIds: string[] }> => {
      const actor = await actorEmail();
      // Independent inserts, run in parallel rather than one-at-a-time — the results are matched
      // back to their own input by array position (allSettled preserves order), so the caller can
      // tell exactly which supplier's rule actually landed instead of only a total count.
      const results = await Promise.allSettled(
        inputs.map((input) =>
          sb.from(TABLE.assignmentRules).insert({ ...input, created_by: actor }),
        ),
      );
      let created = 0;
      let failed = 0;
      const succeededSupplierIds: string[] = [];
      results.forEach((r, i) => {
        if (r.status === "fulfilled" && !r.value.error) {
          created += 1;
          if (inputs[i].supplier_id) succeededSupplierIds.push(inputs[i].supplier_id!);
        } else {
          failed += 1;
        }
      });
      return { created, failed, succeededSupplierIds };
    },
    onSuccess: () => invalidateRuleState(qc),
  });
}

// bank_transactions has no direct UPDATE policy for authenticated, so this goes through the SECURITY DEFINER RPC opos_set_category.
export function useSetTransactionCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { transactionId: string; categoryId: string | null }) => {
      const { error } = await sb.rpc("opos_set_category", {
        p_transaction_id: args.transactionId,
        p_category_id: args.categoryId,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bank_transactions"] }),
  });
}
