import { useState } from "react";
import { ExternalLink, FileText, Loader2, Trash2 } from "lucide-react";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useOutgoingInvoiceFileUrl,
  useSetUploadedOutgoingInvoiceStatus,
  useSoftDeleteOutgoingInvoice,
} from "@/data";
import { errorText, OUTGOING_INVOICE_EFFECTIVE_STATUS_META } from "@/lib/data/format";
import {
  effectiveStatus,
  lexwareInvoiceUrl,
  paymentDueOn,
  type OutgoingStatusValue,
} from "./simple-list-status";
import { useTranslation } from "@/lib/i18n";
import type { OutgoingInvoice, OutgoingVoucherStatus } from "@/lib/data/types";
import { cn } from "@/lib/utils";

export function UploadedBadge() {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
      {t("outgoingInvoices.list.sourceUploaded")}
    </span>
  );
}

const UPLOAD_STATUS_VALUES: OutgoingVoucherStatus[] = ["draft", "open", "paidoff", "voided"];

const STATUS_LABEL_KEY: Record<OutgoingVoucherStatus, OutgoingStatusValue> = {
  draft: "draft",
  open: "open",
  paidoff: "paid",
  voided: "voided",
};

export function StatusCell({ invoice }: { invoice: OutgoingInvoice }) {
  const { t } = useTranslation();
  const setStatus = useSetUploadedOutgoingInvoiceStatus();

  if (invoice.source !== "upload") {
    const effective = effectiveStatus(invoice.status, paymentDueOn(invoice));
    return (
      <Badge
        variant="outline"
        className={cn(
          "whitespace-nowrap font-medium",
          OUTGOING_INVOICE_EFFECTIVE_STATUS_META[effective]?.cls,
        )}
      >
        {t(`outgoingInvoices.status.${effective}`)}
      </Badge>
    );
  }

  return (
    <Select
      value={invoice.status}
      onValueChange={(next) =>
        setStatus.mutate(
          { id: invoice.id, status: next as OutgoingVoucherStatus },
          {
            onError: (e) =>
              toast.error(t("outgoingInvoices.list.statusFailed", { error: errorText(e) })),
          },
        )
      }
      disabled={setStatus.isPending}
    >
      <SelectTrigger className="h-7 w-[120px] text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {UPLOAD_STATUS_VALUES.map((status) => (
          <SelectItem key={status} value={status}>
            {t(`outgoingInvoices.status.${STATUS_LABEL_KEY[status]}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function OpenFileButton({ invoiceId }: { invoiceId: string }) {
  const { t } = useTranslation();
  const fileUrlQ = useOutgoingInvoiceFileUrl(invoiceId, { enabled: false });
  const [loading, setLoading] = useState(false);

  async function openFile() {
    setLoading(true);
    try {
      const res = await fileUrlQ.refetch();
      if (res.data?.previewUrl) {
        window.open(res.data.previewUrl, "_blank", "noreferrer");
      } else {
        toast.error(t("outgoingInvoices.list.fileFailed"));
      }
    } catch (e) {
      toast.error(t("outgoingInvoices.list.fileFailedWithError", { error: errorText(e) }));
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={openFile}
      disabled={loading}
      aria-label={t("outgoingInvoices.list.viewFile")}
      title={t("outgoingInvoices.list.viewFile")}
      className="inline-flex text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />}
    </button>
  );
}

function DeleteButton({ invoice }: { invoice: OutgoingInvoice }) {
  const { t } = useTranslation();
  const softDelete = useSoftDeleteOutgoingInvoice(invoice.id);
  const [reason, setReason] = useState("");

  function confirmDelete() {
    softDelete.mutate(reason.trim(), {
      onSuccess: () => {
        toast.success(t("outgoingInvoices.list.delete.toastOk"));
        setReason("");
      },
      onError: (e) =>
        toast.error(t("outgoingInvoices.list.delete.toastFailed", { error: errorText(e) })),
    });
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          aria-label={t("outgoingInvoices.list.delete.button")}
        >
          <Trash2 className="size-4" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("outgoingInvoices.list.delete.title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("outgoingInvoices.list.delete.desc")}</AlertDialogDescription>
        </AlertDialogHeader>
        <Input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t("outgoingInvoices.list.delete.reasonPlaceholder")}
        />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={softDelete.isPending}>
            {t("outgoingInvoices.list.delete.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={!reason.trim() || softDelete.isPending}
            onClick={confirmDelete}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {t("outgoingInvoices.list.delete.confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function RowActions({ invoice }: { invoice: OutgoingInvoice }) {
  const { t } = useTranslation();
  return (
    <div className="flex shrink-0 items-center justify-end gap-1">
      {invoice.source === "upload" ? (
        <OpenFileButton invoiceId={invoice.id} />
      ) : invoice.accounting_external_id ? (
        <a
          href={lexwareInvoiceUrl(invoice.accounting_external_id)}
          target="_blank"
          rel="noreferrer"
          aria-label={t("outgoingInvoices.list.lexoffice.openInLexware")}
          title={t("outgoingInvoices.list.lexoffice.openInLexware")}
          className="inline-flex text-muted-foreground transition-colors hover:text-foreground"
        >
          <ExternalLink className="size-4" />
        </a>
      ) : null}
      <DeleteButton invoice={invoice} />
    </div>
  );
}
