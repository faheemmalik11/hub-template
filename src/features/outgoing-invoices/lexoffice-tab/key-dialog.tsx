import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useManageLexofficeCompanyKey } from "@/data";
import { errorText } from "@/lib/data/format";
import { useTranslation } from "@/lib/i18n";

export function KeyDialog({
  open,
  onOpenChange,
  companyId,
  companyLabel,
  hasKey,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  companyLabel: string;
  hasKey: boolean;
}) {
  const { t } = useTranslation();
  const manageKey = useManageLexofficeCompanyKey();
  const [apiKey, setApiKey] = useState("");
  const [showRequired, setShowRequired] = useState(false);
  const trimmedKey = apiKey.trim();
  const busy = manageKey.isPending;

  function close(next: boolean) {
    if (busy) return;
    if (!next) {
      setApiKey("");
      setShowRequired(false);
      manageKey.reset();
    }
    onOpenChange(next);
  }

  function test() {
    if (trimmedKey === "") {
      setShowRequired(true);
      return;
    }
    manageKey.mutate(
      { action: "test", companyId, apiKey: trimmedKey },
      {
        onSuccess: (result) =>
          result.ok
            ? toast.success(t("outgoingInvoices.lexoffice.toast.keyWorks"))
            : toast.error(
                t("outgoingInvoices.lexoffice.toast.keyRejected", {
                  error: result.message ?? "",
                }),
              ),
        onError: (error) =>
          toast.error(
            t("outgoingInvoices.lexoffice.toast.keyRejected", { error: errorText(error) }),
          ),
      },
    );
  }

  function save() {
    if (trimmedKey === "") {
      setShowRequired(true);
      return;
    }
    manageKey.mutate(
      { action: "save", companyId, apiKey: trimmedKey },
      {
        onSuccess: (result) => {
          if (!result.ok) {
            toast.error(
              t("outgoingInvoices.lexoffice.toast.actionFailed", { error: result.message ?? "" }),
            );
            return;
          }
          toast.success(t("outgoingInvoices.lexoffice.toast.keySaved"));
          setApiKey("");
          setShowRequired(false);
          manageKey.reset();
          onOpenChange(false);
        },
        onError: (error) =>
          toast.error(
            t("outgoingInvoices.lexoffice.toast.actionFailed", { error: errorText(error) }),
          ),
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t("outgoingInvoices.lexoffice.keyDialog.title", { company: companyLabel })}
          </DialogTitle>
          <DialogDescription>
            {t("outgoingInvoices.lexoffice.keyDialog.description")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="lexoffice-company-key">
            {t("outgoingInvoices.lexoffice.keyDialog.apiKey")}
          </Label>
          <Input
            id="lexoffice-company-key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={apiKey}
            aria-invalid={showRequired}
            placeholder={t("outgoingInvoices.lexoffice.keyDialog.apiKeyPlaceholder")}
            onChange={(event) => {
              setApiKey(event.target.value);
              setShowRequired(false);
            }}
          />
          {hasKey && (
            <p className="text-xs text-muted-foreground">
              {t("outgoingInvoices.lexoffice.keyDialog.keyAlreadySaved")}
            </p>
          )}
          {showRequired && (
            <p role="alert" className="text-xs text-destructive">
              {t("outgoingInvoices.lexoffice.keyDialog.keyRequired")}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)} disabled={busy}>
            {t("outgoingInvoices.lexoffice.keyDialog.cancel")}
          </Button>
          <Button variant="outline" onClick={test} disabled={busy}>
            {busy
              ? t("outgoingInvoices.lexoffice.keyDialog.testing")
              : t("outgoingInvoices.lexoffice.keyDialog.test")}
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy
              ? t("outgoingInvoices.lexoffice.keyDialog.saving")
              : t("outgoingInvoices.lexoffice.keyDialog.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
