import { useState } from "react";
import { KeyRound, Loader2, RefreshCw, Trash2 } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { TableCell, TableRow } from "@/components/ui/table";
import { useManageLexofficeCompanyKey } from "@/data";
import type { LexofficeCompanySettings, LexofficeSyncLogRow } from "@/data";
import { errorText, formatRelativeTime } from "@/lib/data/format";
import type { Company } from "@/lib/data/types";
import { useTranslation } from "@/lib/i18n";
import { KeyDialog } from "./key-dialog";
import { hasSavedKey } from "./sync-summary";

export function CompanyRow({
  company,
  settings,
  lastRun,
  canManageKeys,
  canSync,
  syncing,
  anySyncRunning,
  onSync,
}: {
  company: Company;
  settings: LexofficeCompanySettings | undefined;
  lastRun: LexofficeSyncLogRow | undefined;
  canManageKeys: boolean;
  canSync: boolean;
  syncing: boolean;
  anySyncRunning: boolean;
  onSync: (companyId: string) => void;
}) {
  const { t } = useTranslation();
  const manageKey = useManageLexofficeCompanyKey();
  const [keyDialogOpen, setKeyDialogOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const label = `${company.code} · ${company.name}`;
  const keySaved = hasSavedKey(settings);
  const isEnabled = settings?.is_enabled ?? false;
  const savedNote = settings?.note ?? "";
  const canSyncNow = canSync && keySaved && isEnabled && !anySyncRunning;

  function update(patch: { isEnabled?: boolean; note?: string | null }) {
    manageKey.mutate(
      { action: "update", companyId: company.id, ...patch },
      {
        onSuccess: (result) => {
          if (!result.ok) {
            toast.error(
              t("outgoingInvoices.lexoffice.toast.actionFailed", { error: result.message ?? "" }),
            );
          }
        },
        onError: (error) =>
          toast.error(
            t("outgoingInvoices.lexoffice.toast.actionFailed", { error: errorText(error) }),
          ),
        onSettled: () => setNoteDraft(null),
      },
    );
  }

  function saveNoteIfChanged() {
    if (noteDraft === null || noteDraft.trim() === savedNote.trim()) {
      setNoteDraft(null);
      return;
    }
    update({ note: noteDraft.trim() === "" ? null : noteDraft.trim() });
  }

  function remove() {
    manageKey.mutate(
      { action: "remove", companyId: company.id },
      {
        onSuccess: (result) => {
          if (!result.ok) {
            toast.error(
              t("outgoingInvoices.lexoffice.toast.actionFailed", { error: result.message ?? "" }),
            );
            return;
          }
          toast.success(t("outgoingInvoices.lexoffice.toast.keyRemoved"));
        },
        onError: (error) =>
          toast.error(
            t("outgoingInvoices.lexoffice.toast.actionFailed", { error: errorText(error) }),
          ),
      },
    );
  }

  return (
    <TableRow>
      <TableCell className="font-medium text-foreground">{label}</TableCell>
      <TableCell>
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <Badge variant={keySaved ? "secondary" : "outline"}>
              {keySaved
                ? t("outgoingInvoices.lexoffice.keySaved")
                : t("outgoingInvoices.lexoffice.keyMissing")}
            </Badge>
            <Switch
              checked={isEnabled}
              disabled={!canManageKeys || manageKey.isPending || !settings}
              aria-label={t("outgoingInvoices.lexoffice.enabledLabel", { company: label })}
              onCheckedChange={(checked) => update({ isEnabled: checked })}
            />
          </div>
          <Input
            value={noteDraft ?? savedNote}
            disabled={!canManageKeys || !settings}
            maxLength={200}
            placeholder={t("outgoingInvoices.lexoffice.notePlaceholder")}
            aria-label={t("outgoingInvoices.lexoffice.noteLabel", { company: label })}
            onChange={(event) => setNoteDraft(event.target.value)}
            onBlur={saveNoteIfChanged}
            className="h-8 text-xs"
          />
        </div>
      </TableCell>
      <TableCell className="max-w-[320px] text-sm">
        <LastRunText run={lastRun} />
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap justify-end gap-2">
          {canSync && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              disabled={!canSyncNow}
              title={
                !keySaved
                  ? t("outgoingInvoices.lexoffice.needKeyFirst")
                  : !isEnabled
                    ? t("outgoingInvoices.lexoffice.needEnabled")
                    : undefined
              }
              onClick={() => onSync(company.id)}
            >
              {syncing ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <RefreshCw className="size-3.5" />
              )}
              {syncing
                ? t("outgoingInvoices.lexoffice.syncing")
                : t("outgoingInvoices.lexoffice.syncNow")}
            </Button>
          )}
          {canManageKeys && (
            <>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5"
                onClick={() => setKeyDialogOpen(true)}
              >
                <KeyRound className="size-3.5" />
                {keySaved
                  ? t("outgoingInvoices.lexoffice.replaceKey")
                  : t("outgoingInvoices.lexoffice.setKey")}
              </Button>
              {keySaved && (
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={t("outgoingInvoices.lexoffice.removeKey")}
                  title={t("outgoingInvoices.lexoffice.removeKey")}
                  disabled={manageKey.isPending}
                  onClick={() => setRemoveOpen(true)}
                >
                  <Trash2 className="size-4" />
                </Button>
              )}
            </>
          )}
        </div>
        {canManageKeys && (
          <>
            <KeyDialog
              open={keyDialogOpen}
              onOpenChange={setKeyDialogOpen}
              companyId={company.id}
              companyLabel={label}
              hasKey={keySaved}
            />
            <AlertDialog open={removeOpen} onOpenChange={setRemoveOpen}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    {t("outgoingInvoices.lexoffice.removeConfirm.title", { company: label })}
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    {t("outgoingInvoices.lexoffice.removeConfirm.description")}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>
                    {t("outgoingInvoices.lexoffice.removeConfirm.cancel")}
                  </AlertDialogCancel>
                  <AlertDialogAction onClick={remove}>
                    {t("outgoingInvoices.lexoffice.removeConfirm.confirm")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        )}
      </TableCell>
    </TableRow>
  );
}

function LastRunText({ run }: { run: LexofficeSyncLogRow | undefined }) {
  const { t } = useTranslation();
  if (!run) {
    return (
      <span className="text-muted-foreground">
        {t("outgoingInvoices.lexoffice.lastSync.never")}
      </span>
    );
  }
  const when = formatRelativeTime(run.created_at);
  if (run.status === "error") {
    return (
      <div>
        <p className="font-medium text-destructive">
          {t("outgoingInvoices.lexoffice.lastSync.error", { when })}
        </p>
        {run.error_message && (
          <p className="mt-0.5 break-words text-xs text-muted-foreground">{run.error_message}</p>
        )}
      </div>
    );
  }
  return (
    <span className="text-muted-foreground">
      {t("outgoingInvoices.lexoffice.lastSync.success", {
        when,
        invoices: run.invoices_synced,
        customers: run.customers_synced,
      })}
    </span>
  );
}
