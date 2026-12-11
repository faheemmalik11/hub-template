import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/documents/query-states";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAccountMappingHistory, useDocumentsUnderAccount } from "@/data";
import { formatDateTime, formatMoney } from "@/lib/data/format";
import { useTranslation } from "@/lib/i18n";
import type { AccountMappingHistoryEntry, CostAnalysisAccountMapping } from "@/lib/data/types";

function accountChangeWindows(
  entries: AccountMappingHistoryEntry[],
  createdAt: string,
): Map<string, { from: string; to: string }> {
  const changes = entries
    .filter((entry) => entry.type === "account_mapping_changed")
    .slice()
    .sort((a, b) => a.at.localeCompare(b.at));
  const windows = new Map<string, { from: string; to: string }>();
  changes.forEach((entry, index) => {
    windows.set(entry.id, { from: index === 0 ? createdAt : changes[index - 1].at, to: entry.at });
  });
  return windows;
}

export function AccountMappingHistoryDialog({
  mapping,
  categoryName,
}: {
  mapping: CostAnalysisAccountMapping;
  categoryName: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const historyQ = useAccountMappingHistory(open ? mapping.id : null);
  const entries = useMemo(() => historyQ.data ?? [], [historyQ.data]);
  const windows = useMemo(
    () => accountChangeWindows(entries, mapping.created_at),
    [entries, mapping.created_at],
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          {t("chartOfAccounts.history.button")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {t("chartOfAccounts.history.title", { category: categoryName })}
          </DialogTitle>
          <DialogDescription>{t("chartOfAccounts.history.subtitle")}</DialogDescription>
        </DialogHeader>

        {historyQ.isError ? (
          <ErrorState error={historyQ.error} onRetry={() => historyQ.refetch()} />
        ) : historyQ.isLoading ? (
          <TableSkeleton rows={3} cols={2} />
        ) : entries.length === 0 ? (
          <EmptyState
            title={t("chartOfAccounts.history.empty")}
            hint={t("chartOfAccounts.history.emptyHint")}
          />
        ) : (
          <div className="space-y-3">
            {entries.map((entry) => (
              <div key={entry.id} className="rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge className="border-transparent bg-muted font-medium text-muted-foreground">
                    {t(`chartOfAccounts.history.type.${entry.type}`, { defaultValue: entry.type })}
                  </Badge>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {formatDateTime(entry.at)}
                  </span>
                </div>
                <p className="mt-2 text-sm text-foreground">{entry.text ?? "—"}</p>
                <p className="mt-1 text-xs text-muted-foreground">{entry.actor ?? "—"}</p>
                {windows.has(entry.id) && (
                  <AffectedDocuments
                    categoryId={mapping.category_id}
                    direction={mapping.direction}
                    period={windows.get(entry.id)!}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AffectedDocuments({
  categoryId,
  direction,
  period,
}: {
  categoryId: string;
  direction: "incoming" | "outgoing";
  period: { from: string; to: string };
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const q = useDocumentsUnderAccount({
    categoryId: expanded ? categoryId : null,
    from: period.from,
    to: period.to,
  });
  const rows = q.data ?? [];

  if (direction === "outgoing") {
    return (
      <p className="mt-3 rounded-md bg-muted/40 p-2 text-xs text-muted-foreground">
        {t("chartOfAccounts.history.outgoingNotCovered")}
      </p>
    );
  }

  return (
    <div className="mt-3">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setExpanded((value) => !value)}
      >
        {expanded
          ? t("chartOfAccounts.history.affected.hide")
          : t("chartOfAccounts.history.affected.show")}
      </Button>
      {expanded && (
        <div className="mt-2">
          {q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : q.isLoading ? (
            <TableSkeleton rows={2} cols={3} />
          ) : rows.length === 0 ? (
            <p className="rounded-md bg-muted/40 p-2 text-xs text-muted-foreground">
              {t("chartOfAccounts.history.affected.empty")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("chartOfAccounts.history.affected.col.issuer")}</TableHead>
                  <TableHead>{t("chartOfAccounts.history.affected.col.number")}</TableHead>
                  <TableHead className="text-right">
                    {t("chartOfAccounts.history.affected.col.amount")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="text-sm">{row.issuer ?? "—"}</TableCell>
                    <TableCell className="text-sm">{row.invoice_number ?? "—"}</TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {formatMoney(row.amount_gross, "EUR")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}
    </div>
  );
}
