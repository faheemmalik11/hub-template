import { useEffect, useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";

import { AiImportChartOfAccountsDialog } from "@/components/assignment/ai-import-chart-of-accounts-dialog";
import { ChartAccountDialog } from "@/components/assignment/chart-account-dialog";
import { chartFiscalYearOptions } from "@/components/assignment/chart-of-accounts-years";
import { TablePagination } from "@/components/data-table/table-pagination";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/documents/query-states";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PERMISSIONS } from "@/config/permissions";
import { useChartAccountsPage, useCompanies, useCostAnalysisCategories } from "@/data";
import type { CostAnalysisAccountMapping } from "@/lib/data/types";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import { useDebouncedValue } from "@/lib/use-debounced-value";

const SEARCH_DELAY_MS = 300;

export function ChartOfAccountsTab() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const canWrite = can(PERMISSIONS.rulesWrite);
  const companiesQ = useCompanies();
  const companies = useMemo(() => companiesQ.data ?? [], [companiesQ.data]);
  const categoriesQ = useCostAnalysisCategories();
  const categories = useMemo(() => categoriesQ.data ?? [], [categoriesQ.data]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(() => chartFiscalYearOptions(currentYear), [currentYear]);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [fiscalYear, setFiscalYear] = useState(currentYear);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [dialog, setDialog] = useState<{ account: CostAnalysisAccountMapping | null } | null>(null);

  useEffect(() => {
    if (!companyId && companies.length > 0) setCompanyId(companies[0].id);
  }, [companies, companyId]);

  const debouncedSearch = useDebouncedValue(search, SEARCH_DELAY_MS);
  const matchingCategoryIds = useMemo(() => {
    const term = debouncedSearch.trim().toLowerCase();
    if (!term) return [];
    return categories.filter((c) => c.name.toLowerCase().includes(term)).map((c) => c.id);
  }, [categories, debouncedSearch]);

  const pageQ = useChartAccountsPage({
    companyId,
    fiscalYear,
    search: debouncedSearch,
    matchingCategoryIds,
    page,
    pageSize,
  });
  const rows = pageQ.data?.rows ?? [];
  const total = pageQ.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const hasSearch = debouncedSearch.trim() !== "";

  useEffect(() => {
    if (pageQ.data && page > totalPages) setPage(totalPages);
  }, [pageQ.data, page, totalPages]);

  function changeFilter(apply: () => void) {
    apply();
    setPage(1);
  }

  const categoryName = (m: CostAnalysisAccountMapping) =>
    categoryById.get(m.category_id)?.name ?? "—";

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-full max-w-xs space-y-1.5 sm:w-auto">
            <Label>{t("chartOfAccounts.company")}</Label>
            <Combobox
              value={companyId}
              onValueChange={(v) => changeFilter(() => setCompanyId(v))}
              options={companies.map((g) => ({
                value: g.id,
                label: `${g.code} · ${g.name}`,
                keywords: g.name,
              }))}
              className="w-full sm:w-80"
            />
          </div>
          <div className="w-full space-y-1.5 sm:w-32">
            <Label>{t("chartOfAccounts.fiscalYear")}</Label>
            <Combobox
              value={String(fiscalYear)}
              onValueChange={(v) => changeFilter(() => setFiscalYear(Number(v)))}
              options={yearOptions}
              className="w-full"
            />
          </div>
          <div className="w-full space-y-1.5 sm:w-72">
            <Label>{t("chartOfAccounts.search")}</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => changeFilter(() => setSearch(e.target.value))}
                placeholder={t("chartOfAccounts.searchPlaceholder")}
                className="pl-9"
              />
            </div>
          </div>
        </div>
        {canWrite && companyId && (
          <div className="flex items-center gap-2">
            <Button className="gap-2" onClick={() => setDialog({ account: null })}>
              <Plus className="size-4" /> {t("chartOfAccounts.addAccount.button")}
            </Button>
            <AiImportChartOfAccountsDialog
              companies={companies}
              categories={categories}
              defaultCompanyId={companyId}
              fiscalYearChoices={{ options: yearOptions, defaultYear: fiscalYear }}
            />
          </div>
        )}
      </div>

      {!canWrite && (
        <p className="mt-4 max-w-3xl rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
          {t("chartOfAccounts.addAccount.readOnlyHint")}
        </p>
      )}

      {!companyId ? null : pageQ.isError ? (
        <div className="mt-6">
          <ErrorState error={pageQ.error} onRetry={() => pageQ.refetch()} />
        </div>
      ) : pageQ.isLoading ? (
        <div className="mt-6">
          <TableSkeleton rows={6} cols={4} />
        </div>
      ) : total === 0 ? (
        <div className="mt-6">
          {hasSearch ? (
            <EmptyState
              title={t("chartOfAccounts.noMatches")}
              hint={t("chartOfAccounts.noMatchesHint")}
            />
          ) : (
            <EmptyState
              title={t("chartOfAccounts.emptyForYear")}
              hint={t("chartOfAccounts.emptyForYearHint")}
            />
          )}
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
                  <TableHead className="text-right">{t("chartOfAccounts.col.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>
                      <div className="font-mono text-sm text-foreground">{m.account_number}</div>
                      {m.account_name && (
                        <div className="text-xs text-muted-foreground">{m.account_name}</div>
                      )}
                    </TableCell>
                    <TableCell>{categoryName(m)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{m.note}</TableCell>
                    <TableCell className="text-right">
                      {canWrite && (
                        <Button variant="ghost" size="sm" onClick={() => setDialog({ account: m })}>
                          {t("chartOfAccounts.edit")}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="mt-6 space-y-3 sm:hidden">
            {rows.map((m) => (
              <div key={m.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <span className="font-mono text-sm text-foreground">{m.account_number}</span>
                    {m.account_name && (
                      <span className="ml-2 text-xs text-muted-foreground">{m.account_name}</span>
                    )}
                  </div>
                  <span className="text-sm text-foreground">{categoryName(m)}</span>
                </div>
                {m.note && <p className="mt-1 text-xs text-muted-foreground">{m.note}</p>}
                {canWrite && (
                  <div className="mt-3 flex justify-end">
                    <Button variant="ghost" size="sm" onClick={() => setDialog({ account: m })}>
                      {t("chartOfAccounts.edit")}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
          <TablePagination
            page={page}
            totalPages={totalPages}
            pageSize={pageSize}
            total={total}
            from={from}
            to={to}
            onPage={setPage}
            onPageSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
          />
        </>
      )}

      {dialog && companyId && (
        <ChartAccountDialog
          key={dialog.account?.id ?? "new"}
          open
          onOpenChange={(open) => {
            if (!open) setDialog(null);
          }}
          companyId={companyId}
          fiscalYear={fiscalYear}
          categories={categories}
          account={dialog.account}
        />
      )}
    </div>
  );
}
