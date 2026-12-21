import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/lib/auth";
import { PERMISSIONS } from "@/config/permissions";

import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
  useCostAnalysisAccountMapping,
  useCostAnalysisCategories,
  useSetAccountMappingConfirmed,
  useUpdateAccountMapping,
} from "@/data";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/documents/query-states";
import { TablePagination } from "@/components/data-table/table-pagination";
import { AiImportChartOfAccountsDialog } from "@/components/assignment/ai-import-chart-of-accounts-dialog";
import { AccountMappingHistoryDialog } from "@/components/assignment/account-mapping-history-dialog";
import { pageTitle } from "@/config/brand";
import { errorText, formatDateTimeShort } from "@/lib/data/format";
import type { CostAnalysisAccountMapping } from "@/lib/data/types";
import { useTranslation } from "@/lib/i18n";
import { useTableView } from "@/lib/use-table-view";

export const Route = createFileRoute("/account-mapping/")({
  head: () => ({ meta: [{ title: pageTitle("Kontenzuordnung") }] }),
  staticData: { titleKey: "accountMapping" },
  component: AccountMappingPage,
});

function AccountMappingPage() {
  const { t } = useTranslation();
  return (
    <div>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
        {t("chartOfAccounts.title")}
      </h1>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        {t("chartOfAccounts.subtitle")}
      </p>
      <div className="mt-6">
        <AccountMappingTable />
      </div>
    </div>
  );
}

interface EditState {
  id: string;
  account_number: string;
  account_name: string;
  note: string;
}

function AccountMappingTable() {
  const { t } = useTranslation();
  const companiesQ = useCompanies();
  const companies = useMemo(() => companiesQ.data ?? [], [companiesQ.data]);
  const [companyId, setCompanyId] = useState<string | null>(null);

  // No "all companies" view, same reasoning as the screen this replaces: two companies' rows for
  // the same account number would render as confusingly duplicate lines. No default company is
  // preferred, falls back to the first one once loaded.
  useEffect(() => {
    if (companyId || companies.length === 0) return;
    setCompanyId(companies[0].id);
  }, [companies, companyId]);

  const mappingQ = useCostAnalysisAccountMapping(companyId);
  const categoriesQ = useCostAnalysisCategories();
  const [search, setSearch] = useState("");
  const [edit, setEdit] = useState<EditState | null>(null);
  const { can } = useAuth();
  const canWrite = can(PERMISSIONS.rulesWrite);
  const updateMapping = useUpdateAccountMapping();
  const setConfirmed = useSetAccountMappingConfirmed();

  const categoryById = useMemo(
    () => new Map((categoriesQ.data ?? []).map((c) => [c.id, c])),
    [categoriesQ.data],
  );
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = mappingQ.data ?? [];
    if (!q) return rows;
    return rows.filter((m) =>
      `${m.account_number} ${m.account_name ?? ""} ${categoryById.get(m.category_id)?.name ?? ""} ${m.note ?? ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [mappingQ.data, search, categoryById]);

  const view = useTableView(filtered, {
    sortValue: (m) => m.account_number,
    initialSort: "account_number",
    resetKey: `${companyId ?? ""}-${search}`,
  });

  function startEdit(m: CostAnalysisAccountMapping) {
    setEdit({
      id: m.id,
      account_number: m.account_number,
      account_name: m.account_name ?? "",
      note: m.note ?? "",
    });
  }

  async function saveEdit() {
    if (!edit) return;
    if (!edit.account_number.trim()) return;
    try {
      await updateMapping.mutateAsync({
        id: edit.id,
        account_number: edit.account_number.trim(),
        account_name: edit.account_name.trim() || null,
        note: edit.note.trim() || null,
      });
      setEdit(null);
    } catch (e) {
      toast.error(errorText(e));
    }
  }

  function toggleConfirmed(m: CostAnalysisAccountMapping) {
    setConfirmed.mutate(
      { id: m.id, confirmed: !m.confirmed_at },
      { onError: (e) => toast.error(errorText(e)) },
    );
  }

  function confirmedLabel(m: CostAnalysisAccountMapping) {
    if (!m.confirmed_at) return t("chartOfAccounts.notConfirmed");
    return t("chartOfAccounts.confirmedBy", {
      name: m.confirmed_by ?? "—",
      date: formatDateTimeShort(m.confirmed_at),
    });
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-full max-w-xs space-y-1.5 sm:w-auto">
            <Label>{t("chartOfAccounts.company")}</Label>
            <Combobox
              value={companyId}
              onValueChange={setCompanyId}
              options={companies.map((g) => ({
                value: g.id,
                label: `${g.code} · ${g.name}`,
                keywords: g.name,
              }))}
              className="w-full sm:w-80"
            />
          </div>
          <div className="w-full space-y-1.5 sm:w-72">
            <Label>{t("chartOfAccounts.search")}</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("chartOfAccounts.searchPlaceholder")}
                className="pl-9"
              />
            </div>
          </div>
        </div>
        {canWrite && (
          <AiImportChartOfAccountsDialog
            companies={companies}
            categories={categoriesQ.data ?? []}
            defaultCompanyId={companyId}
          />
        )}
      </div>

      <p className="mt-4 max-w-3xl rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
        {t("chartOfAccounts.hint")}
      </p>

      {!companyId ? null : mappingQ.isError ? (
        <div className="mt-6">
          <ErrorState error={mappingQ.error} onRetry={() => mappingQ.refetch()} />
        </div>
      ) : mappingQ.isLoading ? (
        <div className="mt-6">
          <TableSkeleton rows={6} cols={4} />
        </div>
      ) : (mappingQ.data ?? []).length === 0 ? (
        <div className="mt-6">
          <EmptyState title={t("chartOfAccounts.empty")} hint={t("chartOfAccounts.emptyHint")} />
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title={t("chartOfAccounts.noMatches")}
            hint={t("chartOfAccounts.noMatchesHint")}
          />
        </div>
      ) : (
        <>
          <div className="mt-6 hidden rounded-xl border border-border sm:block overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("chartOfAccounts.col.account")}</TableHead>
                  <TableHead>{t("chartOfAccounts.col.category")}</TableHead>
                  <TableHead>{t("chartOfAccounts.col.note")}</TableHead>
                  <TableHead>{t("chartOfAccounts.col.confirmed")}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {view.pageRows.map((m) =>
                  edit?.id === m.id ? (
                    <TableRow key={m.id}>
                      <TableCell>
                        <div className="flex flex-col gap-1.5">
                          <Input
                            value={edit.account_number}
                            placeholder={t("chartOfAccounts.accountNumber")}
                            onChange={(e) => setEdit({ ...edit, account_number: e.target.value })}
                            className="font-mono text-sm"
                          />
                          <Input
                            value={edit.account_name}
                            placeholder={t("chartOfAccounts.accountName")}
                            onChange={(e) => setEdit({ ...edit, account_name: e.target.value })}
                          />
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {categoryById.get(m.category_id)?.name ?? "—"}
                      </TableCell>
                      <TableCell>
                        <Input
                          value={edit.note}
                          onChange={(e) => setEdit({ ...edit, note: e.target.value })}
                        />
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {confirmedLabel(m)}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          <Button variant="ghost" size="sm" onClick={() => setEdit(null)}>
                            {t("chartOfAccounts.cancel")}
                          </Button>
                          <Button
                            size="sm"
                            onClick={saveEdit}
                            disabled={updateMapping.isPending || !edit.account_number.trim()}
                          >
                            {t("chartOfAccounts.save")}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    <TableRow key={m.id}>
                      <TableCell>
                        <div className="font-mono text-sm text-foreground">{m.account_number}</div>
                        {m.account_name && (
                          <div className="text-xs text-muted-foreground">{m.account_name}</div>
                        )}
                      </TableCell>
                      <TableCell>{categoryById.get(m.category_id)?.name ?? "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{m.note}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={!!m.confirmed_at}
                            onCheckedChange={() => toggleConfirmed(m)}
                            disabled={setConfirmed.isPending || !canWrite}
                          />
                          <span
                            className={
                              m.confirmed_at
                                ? "text-xs text-muted-foreground"
                                : "text-xs font-medium text-amber-600"
                            }
                          >
                            {confirmedLabel(m)}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <AccountMappingHistoryDialog
                            mapping={m}
                            categoryName={categoryById.get(m.category_id)?.name ?? "—"}
                          />
                          {canWrite && (
                            <Button variant="ghost" size="sm" onClick={() => startEdit(m)}>
                              {t("chartOfAccounts.edit")}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ),
                )}
              </TableBody>
            </Table>
          </div>
          <div className="mt-6 space-y-3 sm:hidden">
            {view.pageRows.map((m) => (
              <div key={m.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <span className="font-mono text-sm text-foreground">{m.account_number}</span>
                    {m.account_name && (
                      <span className="ml-2 text-xs text-muted-foreground">{m.account_name}</span>
                    )}
                  </div>
                  <span className="text-sm text-foreground">
                    {categoryById.get(m.category_id)?.name ?? "—"}
                  </span>
                </div>
                {m.note && <p className="mt-1 text-xs text-muted-foreground">{m.note}</p>}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={!!m.confirmed_at}
                      onCheckedChange={() => toggleConfirmed(m)}
                      disabled={setConfirmed.isPending || !canWrite}
                    />
                    <span
                      className={
                        m.confirmed_at
                          ? "text-xs text-muted-foreground"
                          : "text-xs font-medium text-amber-600"
                      }
                    >
                      {confirmedLabel(m)}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    <AccountMappingHistoryDialog
                      mapping={m}
                      categoryName={categoryById.get(m.category_id)?.name ?? "—"}
                    />
                    {canWrite && (
                      <Button variant="ghost" size="sm" onClick={() => startEdit(m)}>
                        {t("chartOfAccounts.edit")}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <TablePagination
            page={view.page}
            totalPages={view.totalPages}
            pageSize={view.pageSize}
            total={view.total}
            from={view.from}
            to={view.to}
            onPage={view.setPage}
            onPageSize={view.setPageSize}
          />
        </>
      )}
    </div>
  );
}
