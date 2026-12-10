import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { EDGE_FUNCTION } from "@/config/edge-functions";
import { TABLE } from "@/config/tables";
import { STALE, sb } from "@/data/client";
import type { FilingFailure } from "@/lib/data/types";

// Open filing failures for one document (migration 0122). Acknowledged rows are excluded -- once
// resolved or dismissed, a failure leaves this list, the same way an acknowledged DATEV bounce
// leaves its own screen.
export function useFilingFailures(documentId: string) {
  return useQuery({
    queryKey: ["filing_failures", documentId],
    enabled: !!documentId,
    staleTime: STALE,
    queryFn: async (): Promise<FilingFailure[]> => {
      const { data, error } = await sb
        .from(TABLE.filingFailures)
        .select("*")
        .eq("document_id", documentId)
        .is("acknowledged_at", null)
        .order("failed_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as FilingFailure[];
    },
  });
}

export interface FilingSuccess {
  web_url: string | null;
  filename: string | null;
}

// The filed copy itself, once one exists. Mirrors how `accounting_external_id` drives the
// Lexware "sent" badge -- this is the same kind of positive confirmation, for filing.
export function useFilingSuccess(documentId: string) {
  return useQuery({
    queryKey: ["filing_success", documentId],
    enabled: !!documentId,
    staleTime: STALE,
    queryFn: async (): Promise<FilingSuccess | null> => {
      const { data, error } = await sb
        .from(TABLE.documentFiles)
        .select("web_url, filename")
        .eq("document_id", documentId)
        .eq("role", "filed")
        .is("deleted_at", null)
        .maybeSingle();
      if (error) throw error;
      return data as FilingSuccess | null;
    },
  });
}

export function useAcknowledgeFilingFailure(documentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (failureId: string) => {
      const { error } = await sb.rpc("acknowledge_filing_failure", { p_failure_id: failureId });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["filing_failures", documentId] }),
  });
}

// Retries a real filing attempt (incoming-document-filing), scoped to the one book-keeping filing
// strategy a Hub-side retry can safely reproduce -- see that function's own header comment. A
// `skipped` response is not an error: the mutation resolves with it so the caller can show the
// right message instead of a generic failure toast.
export interface RetryIncomingDocumentFilingResult {
  filed?: boolean;
  webUrl?: string;
  skipped?: string;
  resolved?: boolean;
}

export function useRetryIncomingDocumentFiling(documentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<RetryIncomingDocumentFilingResult> => {
      const { data, error } = await sb.functions.invoke(EDGE_FUNCTION.incomingDocumentFiling, {
        body: { document_id: documentId },
      });
      // Both branches below can carry the edge function's raw reason text (the same text already
      // recorded via mark_sharepoint_filing_failed) -- the toast only needs to know an attempt
      // failed, not repeat that raw text, so neither is passed through to the caller.
      if (error) throw new Error("retry failed");
      const result = (data ?? {}) as RetryIncomingDocumentFilingResult & { error?: string };
      if (result.error) throw new Error("retry failed");
      return result;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["filing_failures", documentId] });
      qc.invalidateQueries({ queryKey: ["filing_success", documentId] });
    },
  });
}
