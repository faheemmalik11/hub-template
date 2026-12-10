import { AlertTriangle, Loader2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useAcknowledgeFilingFailure, useFilingFailures } from "@/data";
import { useTranslation } from "@/lib/i18n";

// An acknowledged failure leaves the screen, same reasoning as LexofficeDocumentSyncCard.
export function FilingFailureCard({ documentId }: { documentId: string }) {
  const { t } = useTranslation();
  const failuresQ = useFilingFailures(documentId);
  const acknowledge = useAcknowledgeFilingFailure(documentId);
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
        />
      ))}
    </div>
  );
}

function FilingFailureRow({
  documentId,
  failure,
  acknowledge,
}: {
  documentId: string;
  failure: { id: string; reason: string | null };
  acknowledge: ReturnType<typeof useAcknowledgeFilingFailure>;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-base text-foreground">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-destructive/10 text-destructive">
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
            target="_blank"
            className="mt-2 inline-block text-xs text-muted-foreground underline-offset-2 hover:underline"
          >
            {t("documents.detail.filingFailure.viewInLog")}
          </Link>
        )}
        <Button
          variant="default"
          size="sm"
          className="mt-3 gap-2 rounded-full shadow-none"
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
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
      <p className="min-w-0 text-sm font-medium text-destructive">
        {t("documents.list.filingFailure.notFiled")}
      </p>
    </div>
  );
}
