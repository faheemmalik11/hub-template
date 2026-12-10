import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useAcknowledgeFilingFailure, useFilingFailures } from "@/data";
import { useTranslation } from "@/lib/i18n";

// Only while there's an open failure to show -- an acknowledged one leaves the screen, same
// reasoning as LexofficeDocumentSyncCard: a resolved state that stays visible outstays its welcome.
export function FilingFailureCard({ documentId }: { documentId: string }) {
  const { t } = useTranslation();
  const failuresQ = useFilingFailures(documentId);
  const acknowledge = useAcknowledgeFilingFailure(documentId);
  const failures = failuresQ.data ?? [];

  if (failures.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      {failures.map((failure) => (
        <div
          key={failure.id}
          className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-base text-foreground"
        >
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" />
          <div>
            <p className="font-medium">{t("documents.detail.filingFailure.title")}</p>
            <p className="mt-0.5 text-muted-foreground">
              {failure.reason ?? t("documents.detail.filingFailure.notFiled")}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3 gap-2 shadow-none"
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
      ))}
    </div>
  );
}

// List-row cell: a document carrying at least one open filing failure. Read directly off an
// embedded `filing_failures` select (role filtered to open rows), not a second query per row --
// the same pattern `lexoffice_sync_error` already uses on this screen.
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
      <div className="min-w-0">
        <p className="text-sm font-medium text-destructive">
          {t("documents.list.filingFailure.notFiled")}
        </p>
        {open[0].reason && (
          <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{open[0].reason}</p>
        )}
      </div>
    </div>
  );
}
