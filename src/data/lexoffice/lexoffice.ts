import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { TABLE } from "@/config/tables";
import { EDGE_FUNCTION, type EdgeFunctionName } from "@/config/edge-functions";
import { STALE, sb } from "@/data/client";
import { edgeFunctionErrorText } from "@/lib/data/format";

export interface LexofficeCompanySettings {
  company_id: string;
  is_enabled: boolean;
  note: string | null;
  key_saved_at: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface LexofficeSyncLogRow {
  id: string;
  company_id: string;
  status: "success" | "error";
  invoices_synced: number;
  customers_synced: number;
  error_message: string | null;
  triggered_by: string | null;
  created_at: string;
}

export interface LexofficeSyncResult {
  companyId: string;
  status: "success" | "error";
  invoicesSynced: number;
  customersSynced: number;
  error?: string;
}

export type LexofficeKeyAction = "save" | "test" | "remove" | "update";

export interface LexofficeKeyInput {
  action: LexofficeKeyAction;
  companyId: string;
  apiKey?: string;
  isEnabled?: boolean;
  note?: string | null;
}

export interface LexofficeKeyResult {
  ok: boolean;
  message?: string;
}

export interface LexofficeDraftLineItem {
  description: string;
  quantity: number;
  unitName: string;
  unitPriceNet: number;
  vatRate: number;
}

export interface LexofficeDraftInput {
  companyId: string;
  customerId: string;
  voucherDate: string;
  paymentTermDays?: number | null;
  lineItems: LexofficeDraftLineItem[];
}

export interface LexofficeDraftResult {
  outgoingInvoiceId: string;
  lexofficeVoucherId: string;
}

async function invokeLexofficeFunction<T extends { error?: string }>(
  name: EdgeFunctionName,
  body: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await sb.functions.invoke(name, { body });
  if (error) throw new Error(await edgeFunctionErrorText(error));
  const result = (data ?? {}) as T;
  if (result.error) throw new Error(result.error);
  return result;
}

export function useLexofficeCompanySettings(opts?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ["lexoffice", "settings"],
    enabled: opts?.enabled ?? true,
    staleTime: STALE,
    queryFn: async (): Promise<LexofficeCompanySettings[]> => {
      const { data, error } = await sb.from(TABLE.lexofficeCompanySettings).select("*");
      if (error) throw error;
      return (data ?? []) as LexofficeCompanySettings[];
    },
  });
}

export function useLexofficeSyncLog(opts: { companyIds: string[]; enabled?: boolean }) {
  const companyIds = [...new Set(opts.companyIds)].sort();
  return useQuery({
    queryKey: ["lexoffice", "sync-log", companyIds],
    enabled: (opts.enabled ?? true) && companyIds.length > 0,
    staleTime: STALE,
    queryFn: async (): Promise<LexofficeSyncLogRow[]> => {
      const perCompany = await Promise.all(
        companyIds.map(async (companyId) => {
          const { data, error } = await sb
            .from(TABLE.lexofficeSyncLog)
            .select("*")
            .eq("company_id", companyId)
            .order("created_at", { ascending: false })
            .limit(1);
          if (error) throw error;
          return (data ?? []) as LexofficeSyncLogRow[];
        }),
      );
      return perCompany.flat();
    },
  });
}

export function useSyncLexofficeCompanies() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (companyId?: string): Promise<LexofficeSyncResult[]> => {
      const result = await invokeLexofficeFunction<{
        results?: LexofficeSyncResult[];
        error?: string;
      }>(EDGE_FUNCTION.lexofficeCompanySync, companyId ? { companyId } : {});
      return result.results ?? [];
    },
    onSettled: async () => {
      await qc.invalidateQueries({ queryKey: ["lexoffice"] });
      await qc.invalidateQueries({ queryKey: ["outgoing_invoices"] });
      await qc.invalidateQueries({ queryKey: ["customers"] });
    },
  });
}

export function useManageLexofficeCompanyKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LexofficeKeyInput): Promise<LexofficeKeyResult> =>
      invokeLexofficeFunction<LexofficeKeyResult & { error?: string }>(
        EDGE_FUNCTION.lexofficeCompanyKey,
        { ...input },
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["lexoffice"] }),
  });
}

export function useCreateLexofficeDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LexofficeDraftInput): Promise<LexofficeDraftResult> =>
      invokeLexofficeFunction<LexofficeDraftResult & { error?: string }>(
        EDGE_FUNCTION.lexofficeDraftCreate,
        { ...input },
      ),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["outgoing_invoices"] });
      await qc.invalidateQueries({ queryKey: ["customers"] });
    },
  });
}
