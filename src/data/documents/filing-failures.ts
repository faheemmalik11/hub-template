import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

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
