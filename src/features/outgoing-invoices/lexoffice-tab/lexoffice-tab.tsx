import { useMemo, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { ErrorState, TableSkeleton } from "@/components/documents/query-states";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useCompanies,
  useLexofficeCompanySettings,
  useLexofficeSyncLog,
  useSyncLexofficeCompanies,
} from "@/data";
import { useFeature } from "@/data/use-feature";
import { PERMISSIONS } from "@/config/permissions";
import { errorText } from "@/lib/data/format";
import { useTranslation } from "@/lib/i18n";
import { CompanyRow } from "./company-row";
import {
  companiesReadyToSync,
  hasSavedKey,
  latestRunByCompany,
  summarizeSyncResults,
} from "./sync-summary";

export function LexofficeTab() {
  const { t } = useTranslation();
  const canManageKeys = useFeature(PERMISSIONS.lexofficeCompanyKeys);
  const canSync = useFeature(PERMISSIONS.lexofficeSync);
  const companiesQ = useCompanies();
  const settingsQ = useLexofficeCompanySettings();
  const sync = useSyncLexofficeCompanies();
  const [syncingCompanyId, setSyncingCompanyId] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);

  const companies = companiesQ.data ?? [];
  const settings = useMemo(() => settingsQ.data ?? [], [settingsQ.data]);
  const settingCompanyIds = useMemo(() => settings.map((row) => row.company_id), [settings]);
  const logQ = useLexofficeSyncLog({ companyIds: settingCompanyIds });
  const settingsByCompany = useMemo(
    () => new Map(settings.map((row) => [row.company_id, row])),
    [settings],
  );
  const lastRunByCompany = useMemo(() => latestRunByCompany(logQ.data ?? []), [logQ.data]);
  const readyCompanyIds = useMemo(() => companiesReadyToSync(settings), [settings]);
  const anyKeySaved = settings.some((row) => hasSavedKey(row));
  const anySyncRunning = sync.isPending;

  function runSync(companyId?: string) {
    if (sync.isPending) return;
    setSyncingCompanyId(companyId ?? null);
    setSyncingAll(!companyId);
    sync.mutate(companyId, {
      onSuccess: (results) => {
        const summary = summarizeSyncResults(results);
        if (summary.isEmpty) {
          toast.info(t("outgoingInvoices.lexoffice.toast.nothingToSync"));
        } else if (summary.failedCount > 0 && summary.failedCount === results.length) {
          toast.error(
            t("outgoingInvoices.lexoffice.toast.syncFailed", { error: summary.firstError ?? "" }),
          );
        } else if (summary.failedCount > 0) {
          toast.error(
            t("outgoingInvoices.lexoffice.toast.partiallyFailed", {
              error: summary.firstError ?? "",
            }),
          );
        } else {
          toast.success(
            t("outgoingInvoices.lexoffice.toast.synced", {
              invoices: summary.invoices,
              customers: summary.customers,
            }),
          );
        }
      },
      onError: (error) =>
        toast.error(t("outgoingInvoices.lexoffice.toast.syncFailed", { error: errorText(error) })),
      onSettled: () => {
        setSyncingCompanyId(null);
        setSyncingAll(false);
      },
    });
  }

  const loadError = companiesQ.error ?? settingsQ.error ?? logQ.error;

  return (
    <div data-tour="lexoffice-overview" className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          {t("outgoingInvoices.lexoffice.intro")}
        </p>
        {canSync && readyCompanyIds.length > 1 && (
          <Button
            variant="outline"
            className="gap-2 shadow-none"
            disabled={anySyncRunning}
            onClick={() => runSync()}
          >
            {syncingAll ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <RefreshCw className="size-4" />
            )}
            {syncingAll
              ? t("outgoingInvoices.lexoffice.syncingAll")
              : t("outgoingInvoices.lexoffice.syncAll")}
          </Button>
        )}
      </div>

      {loadError ? (
        <div className="mt-4">
          <ErrorState
            error={loadError}
            onRetry={() => {
              void companiesQ.refetch();
              void settingsQ.refetch();
              void logQ.refetch();
            }}
          />
        </div>
      ) : companiesQ.isLoading || settingsQ.isLoading ? (
        <div className="mt-4">
          <TableSkeleton rows={4} cols={4} />
        </div>
      ) : (
        <>
          {!anyKeySaved && (
            <div className="mt-4 rounded-xl border border-border bg-muted/40 p-4 text-sm">
              <p className="font-medium text-foreground">{t("outgoingInvoices.lexoffice.empty")}</p>
              {canManageKeys && (
                <p className="mt-1 text-muted-foreground">
                  {t("outgoingInvoices.lexoffice.emptyCanSet")}
                </p>
              )}
            </div>
          )}
          <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
            <Table className="min-w-[760px]">
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>{t("outgoingInvoices.lexoffice.col.company")}</TableHead>
                  <TableHead>{t("outgoingInvoices.lexoffice.col.access")}</TableHead>
                  <TableHead>{t("outgoingInvoices.lexoffice.col.lastSync")}</TableHead>
                  <TableHead className="text-right">
                    {t("outgoingInvoices.lexoffice.col.actions")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {companies.map((company) => (
                  <CompanyRow
                    key={company.id}
                    company={company}
                    settings={settingsByCompany.get(company.id)}
                    lastRun={lastRunByCompany.get(company.id)}
                    canManageKeys={canManageKeys}
                    canSync={canSync}
                    syncing={
                      syncingCompanyId === company.id ||
                      (syncingAll && readyCompanyIds.includes(company.id))
                    }
                    anySyncRunning={anySyncRunning}
                    onSync={runSync}
                  />
                ))}
                {companies.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                      {t("outgoingInvoices.lexoffice.noCompanies")}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}
