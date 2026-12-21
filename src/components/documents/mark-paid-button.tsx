import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useUpdateDocument } from "@/data";
import { errorText } from "@/lib/data/format";

export function MarkPaidButton({ documentId, name }: { documentId: string; name: string }) {
  const { t } = useTranslation();
  const updateDocument = useUpdateDocument(documentId);
  const [asking, setAsking] = useState(false);

  function markAsPaid() {
    updateDocument.mutate(
      {
        changes: {
          paid_at: new Date().toISOString(),
          paid_source: "manual",
          lexoffice_open_amount: 0,
        },
        activityLog: { type: "change", text: "Manuell als bezahlt markiert" },
      },
      {
        onSuccess: () => {
          toast.success(t("openItems.markPaid.done"));
        },
        onError: (error) =>
          toast.error(t("openItems.markPaid.failed", { error: errorText(error) })),
      },
    );
  }

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        disabled={updateDocument.isPending}
        onClick={() => setAsking(true)}
      >
        {t("openItems.markPaid.button")}
      </Button>
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("openItems.markPaid.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("openItems.markPaid.text", { name })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("openItems.markPaid.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={markAsPaid}>
              {t("openItems.markPaid.button")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
