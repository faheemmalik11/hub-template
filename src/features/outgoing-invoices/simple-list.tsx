import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import { AlertTriangle, CheckCircle2, Clock, Plus, Search, UploadCloud } from "lucide-react";

import { QueueKpiRow } from "@/components/invoice-queue/queue-kpi-row";
import type { QueueTone } from "@/components/invoice-queue/queue-kpi-card";
import { SortableColumnHeader } from "@/components/data-table/sortable-column-header";
import { FilterPopover } from "@/components/data-table/filter-popover";
import { FilterPills } from "@/components/data-table/filter-pills";
import type { FilterField } from "@/components/data-table/filter-fields";
import { TablePagination } from "@/components/data-table/table-pagination";
import { CompanyChip } from "@/components/documents/badges";
import { ErrorState, TableSkeleton } from "@/components/documents/query-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCompanies, useOutgoingInvoicePage, useOutgoingInvoiceQueue } from "@/data";
import type { OutgoingInvoiceListSort } from "@/data";
import { useFeature } from "@/data/use-feature";
import { PERMISSIONS } from "@/config/permissions";
import { brandVars } from "@/config/brand";
import { formatDate, formatEUR } from "@/lib/data/format";
import { useTranslation } from "@/lib/i18n";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useTabParam } from "@/lib/use-tab-param";
import type { SortDir } from "@/lib/use-table-view";
import { LexofficeTab } from "./lexoffice-tab/lexoffice-tab";
import { RowActions, StatusCell, UploadedBadge } from "./simple-list-row-parts";
import {
  OUTGOING_STATUS_VALUES,
  paymentDueOn,
  type OutgoingStatusValue,
} from "./simple-list-status";

const ALL = "__alle";
const INVOICES_TAB = "invoices";
const LEXOFFICE_TAB = "lexoffice";

type QueueSpec = {
  key: OutgoingStatusValue;
  tone: QueueTone;
  icon: ComponentType<{ className?: string }>;
};

const QUEUE_SPECS: QueueSpec[] = [
  { key: "open", tone: "warning", icon: Clock },
  { key: "overdue", tone: "danger", icon: AlertTriangle },
  { key: "paid", tone: "success", icon: CheckCircle2 },
];

export function OutgoingInvoicesSimpleList({ requestedStatus }: { requestedStatus?: string }) {
  const { t } = useTranslation();
  const canUpload = useFeature(PERMISSIONS.outgoingInvoicesUpload);
  const hasLexofficeTab = useFeature(PERMISSIONS.outgoingInvoicesLexofficeTab);
  const canCreateDraft = useFeature(PERMISSIONS.outgoingInvoicesCreateDraft);
  const availableTabs = hasLexofficeTab
    ? ([INVOICES_TAB, LEXOFFICE_TAB] as const)
    : ([INVOICES_TAB] as const);
  const [tab, setTab] = useTabParam(availableTabs, INVOICES_TAB);
  const [companyId, setCompanyId] = useState(ALL);
  const requested = OUTGOING_STATUS_VALUES.find((value) => value === requestedStatus);
  const [status, setStatus] = useState<OutgoingStatusValue | typeof ALL>(requested ?? ALL);
  useEffect(() => {
    if (requested) setStatus(requested);
  }, [requested]);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [sort, setSort] = useState<OutgoingInvoiceListSort>("date");
  const [dir, setDir] = useState<SortDir>("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const filterKey = `${companyId}:${status}:${debouncedSearch}:${sort}:${dir}`;
  const [seenFilterKey, setSeenFilterKey] = useState(filterKey);
  if (filterKey !== seenFilterKey) {
    setSeenFilterKey(filterKey);
    setPage(1);
  }

  const companies = useCompanies().data ?? [];
  const invoicesQ = useOutgoingInvoicePage({
    companyId: companyId === ALL ? undefined : companyId,
    search: debouncedSearch,
    status: status === ALL ? undefined : status,
    sort,
    dir,
    page,
    pageSize,
  });
  const queueQ = useOutgoingInvoiceQueue({
    companyId: companyId === ALL ? undefined : companyId,
    search: debouncedSearch,
  });
  const invoices = invoicesQ.data?.rows ?? [];
  const total = invoicesQ.data?.total ?? 0;

  const queueCards = useMemo(
    () =>
      QUEUE_SPECS.map((spec) => {
        const figures = queueQ.data?.[spec.key] ?? { count: 0, amountGross: 0 };
        return {
          key: spec.key,
          label: t(`outgoingInvoices.list.queue.${spec.key}.label`),
          description: t(`outgoingInvoices.list.queue.${spec.key}.desc`),
          count: String(figures.count),
          amount: formatEUR(figures.amountGross),
          tone: spec.tone,
          icon: spec.icon,
          active: status === spec.key,
          onSelect: () => setStatus(status === spec.key ? ALL : spec.key),
        };
      }),
    [queueQ.data, status, t],
  );

  const filterFields: FilterField[] = [
    {
      kind: "select",
      key: "company",
      label: t("outgoingInvoices.list.filter.company"),
      value: companyId,
      defaultValue: ALL,
      options: [
        { value: ALL, label: t("outgoingInvoices.list.filter.allCompanies") },
        ...companies.map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` })),
      ],
      onChange: setCompanyId,
    },
    {
      kind: "select",
      key: "status",
      label: t("outgoingInvoices.list.filter.status"),
      value: status,
      defaultValue: ALL,
      options: [
        { value: ALL, label: t("outgoingInvoices.list.filter.allStatuses") },
        ...OUTGOING_STATUS_VALUES.map((value) => ({
          value,
          label: t(`outgoingInvoices.status.${value}`),
        })),
      ],
      onChange: (value) => setStatus(value as OutgoingStatusValue | typeof ALL),
    },
  ];

  function toggleSort(column: string) {
    if (column === sort) {
      setDir(dir === "asc" ? "desc" : "asc");
      return;
    }
    setSort(column as OutgoingInvoiceListSort);
    setDir("asc");
  }

  const sortHeader = (column: OutgoingInvoiceListSort, label: string, right = false) => (
    <SortableColumnHeader
      column={column}
      sort={sort}
      dir={dir}
      onSort={toggleSort}
      align={right ? "right" : "left"}
    >
      {label}
    </SortableColumnHeader>
  );

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
            {t("outgoingInvoices.title")}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t(
              canUpload ? "outgoingInvoices.subtitle" : "outgoingInvoices.subtitleGeneratedOnly",
              brandVars(),
            )}
          </p>
        </div>
        {(canUpload || canCreateDraft) && (
          <div className="flex flex-wrap items-center gap-2" data-tour="outgoing-actions">
            {canCreateDraft && (
              <Button asChild className="gap-2 shadow-none" data-tour="outgoing-create-draft">
                <Link to="/outgoing-invoices/new">
                  <Plus className="size-4" /> {t("outgoingInvoices.newDraft.button")}
                </Link>
              </Button>
            )}
            {canUpload && (
              <Button asChild variant="outline" className="gap-2 shadow-none">
                <Link to="/outgoing-invoices/upload">
                  <UploadCloud className="size-4" /> {t("outgoingInvoices.upload.button")}
                </Link>
              </Button>
            )}
          </div>
        )}
      </div>

      {availableTabs.length > 1 && (
        <Tabs value={tab} onValueChange={setTab} className="mt-6">
          <TabsList data-tour="outgoing-tabs">
            <TabsTrigger value={INVOICES_TAB}>
              {t("outgoingInvoices.lexoffice.tab.invoices")}
            </TabsTrigger>
            <TabsTrigger value={LEXOFFICE_TAB}>
              {t("outgoingInvoices.lexoffice.tab.lexoffice")}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      {tab === LEXOFFICE_TAB ? (
        <LexofficeTab />
      ) : (
        <>
          <div data-tour="outgoing-queue">
            <QueueKpiRow className="mt-6" cards={queueCards} loading={queueQ.isLoading} />
          </div>

          <div data-tour="outgoing-filters" className="mt-4 flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:max-w-sm sm:flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("outgoingInvoices.list.search")}
                aria-label={t("outgoingInvoices.list.search")}
                className="pl-9"
              />
            </div>
            <FilterPopover
              fields={filterFields}
              labels={{
                button: t("outgoingInvoices.list.filter.button"),
                title: t("outgoingInvoices.list.filter.title"),
                reset: t("outgoingInvoices.list.filter.reset"),
              }}
            />
          </div>
          <FilterPills className="mt-3" fields={filterFields} />

          <div data-tour="outgoing-table">
            {invoicesQ.isError ? (
              <div className="mt-4">
                <ErrorState error={invoicesQ.error} onRetry={() => invoicesQ.refetch()} />
              </div>
            ) : invoicesQ.isLoading ? (
              <div className="mt-4">
                <TableSkeleton rows={8} cols={6} />
              </div>
            ) : (
              <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
                <Table className="min-w-[900px]">
                  <TableHeader>
                    <TableRow className="bg-muted/40">
                      <TableHead>{t("outgoingInvoices.list.col.nr")}</TableHead>
                      {sortHeader("customer", t("outgoingInvoices.list.col.customer"))}
                      <TableHead>{t("outgoingInvoices.list.col.company")}</TableHead>
                      {sortHeader("date", t("outgoingInvoices.list.col.date"))}
                      {sortHeader("due", t("outgoingInvoices.list.col.due"))}
                      {sortHeader("amount", t("outgoingInvoices.list.col.amount"), true)}
                      <TableHead>{t("outgoingInvoices.list.col.status")}</TableHead>
                      <TableHead className="w-[70px]" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoices.map((inv) => (
                      <TableRow key={inv.id} data-focus-row>
                        <TableCell className="font-medium text-foreground">
                          <div className="flex items-center gap-2">
                            <span>{inv.invoice_number ?? t("outgoingInvoices.list.draft")}</span>
                            {inv.source === "upload" && <UploadedBadge />}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-foreground">
                          {inv.customers?.name ?? "—"}
                        </TableCell>
                        <TableCell>
                          <CompanyChip
                            code={companies.find((c) => c.id === inv.company_id)?.code ?? null}
                          />
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground tabular-nums">
                          {formatDate(inv.invoice_date)}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground tabular-nums">
                          {formatDate(paymentDueOn(inv))}
                          {!inv.due_date && inv.expected_payment_on && (
                            <span className="ml-1 text-xs">
                              {t("outgoingInvoices.list.expected")}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatEUR(inv.amount_gross)}
                        </TableCell>
                        <TableCell>
                          <StatusCell invoice={inv} />
                        </TableCell>
                        <TableCell>
                          <RowActions invoice={inv} />
                        </TableCell>
                      </TableRow>
                    ))}
                    {total === 0 && (
                      <TableRow>
                        <TableCell colSpan={8} className="py-12 text-center text-muted-foreground">
                          {t("outgoingInvoices.list.empty")}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            )}

            {!invoicesQ.isError && !invoicesQ.isLoading && total > 0 && (
              <TablePagination
                page={page}
                totalPages={Math.max(1, Math.ceil(total / pageSize))}
                pageSize={pageSize}
                total={total}
                from={(page - 1) * pageSize + 1}
                to={Math.min(page * pageSize, total)}
                onPage={setPage}
                onPageSize={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
