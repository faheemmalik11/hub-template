import { AlertTriangle, Loader2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  useAcknowledgeFilingFailure,
  useFilingFailures,
  useRetryIncomingDocumentFiling,
} from "@/data";
import type { RetryIncomingDocumentFilingResult } from "@/data/documents/filing-failures";
import { useFeature } from "@/data/use-feature";
import { PERMISSIONS } from "@/config/permissions";
import { useTranslation } from "@/lib/i18n";

// An acknowledged failure leaves the screen, same reasoning as LexofficeDocumentSyncCard.
export function FilingFailureCard({ documentId }: { documentId: string }) {
  const { t } = useTranslation();
  const canRetry = useFeature(PERMISSIONS.documentsSharepointFiling);
  const failuresQ = useFilingFailures(documentId);
  const acknowledge = useAcknowledgeFilingFailure(documentId);
  const retry = useRetryIncomingDocumentFiling(documentId);
  const failures = failuresQ.data ?? [];

  if (failures.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      {failures.map((failure) => (
        <FilingFailureRow
          key={failure.id}
          documentId={documentId}
          failure={failure}
          acknowledge={acknowledge}
          retry={canRetry ? retry : null}
        />
      ))}
    </div>
  );
}

function FilingFailureRow({
  documentId,
  failure,
  acknowledge,
  retry,
}: {
  documentId: string;
  failure: { id: string; reason: string | null };
  acknowledge: ReturnType<typeof useAcknowledgeFilingFailure>;
  retry: ReturnType<typeof useRetryIncomingDocumentFiling> | null;
}) {
  const { t } = useTranslation();

  function requestRetry() {
    if (!retry) return;
    retry.mutate(undefined, {
      onSuccess: (result: RetryIncomingDocumentFilingResult) => {
        if (result.skipped === "already filed") {
          toast.success(t("documents.detail.filingFailure.retryAlreadyFiled"));
        } else if (result.skipped) {
          toast.error(t("documents.detail.filingFailure.retryUnsupported"));
        } else {
          toast.success(t("documents.detail.filingFailure.retrySuccess"));
        }
      },
      onError: () => toast.error(t("documents.detail.filingFailure.retryFailed")),
    });
  }

  return (
    <div className="flex items-start gap-3 rounded-xl border border-danger/40 bg-danger-soft p-4 text-base text-foreground">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-danger/10 text-danger">
        <AlertTriangle className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-foreground">
          {t("documents.detail.filingFailure.notFiled")}
        </p>
        {failure.reason && (
          <Link
            to="/activity-log"
            search={{ tab: "aenderungen", search: documentId }}
            className="mt-2 block w-fit text-xs text-muted-foreground underline-offset-2 hover:underline"
          >
            {t("documents.detail.filingFailure.viewInLog")}
          </Link>
        )}
        <div className="mt-3 flex items-center gap-2">
          {retry && (
            <Button
              variant="default"
              size="sm"
              className="gap-2 rounded-full shadow-none"
              disabled={retry.isPending}
              onClick={requestRetry}
            >
              {retry.isPending && <Loader2 className="size-3.5 animate-spin" />}
              {retry.isPending
                ? t("documents.detail.filingFailure.retrying")
                : t("documents.detail.filingFailure.retry")}
            </Button>
          )}
          <Button
            variant={retry ? "outline" : "default"}
            size="sm"
            className="gap-2 rounded-full shadow-none"
            disabled={acknowledge.isPending}
            onClick={() =>
              acknowledge.mutate(failure.id, {
                onSuccess: () =>
                  toast.success(t("documents.detail.filingFailure.acknowledgeSuccess")),
                onError: (error) =>
                  toast.error(
                    t("documents.detail.filingFailure.acknowledgeFailed", {
                      error: error.message,
                    }),
                  ),
              })
            }
          >
            {acknowledge.isPending && <Loader2 className="size-3.5 animate-spin" />}
            {acknowledge.isPending
              ? t("documents.detail.filingFailure.acknowledging")
              : t("documents.detail.filingFailure.acknowledge")}
          </Button>
        </div>
      </div>
    </div>
  );
}

// Reads the embedded `filing_failures` select rather than a second query per row, same as `lexoffice_sync_error`.
export function FilingFailureCell({
  doc,
}: {
  doc: { filing_failures?: { reason: string | null }[] | null };
}) {
  const { t } = useTranslation();
  const open = doc.filing_failures ?? [];
  if (open.length === 0) return null;

  return (
    <div className="flex w-[280px] items-start gap-2">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" />
      <p className="min-w-0 text-sm font-medium text-danger">
        {t("documents.list.filingFailure.notFiled")}
      </p>
    </div>
  );
}
