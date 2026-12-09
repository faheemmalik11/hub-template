import { useMemo } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  FileOutput,
  FileText,
  Handshake,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { KpiCard } from "@/components/dashboard/kpi-card";
import { TrendChart, type TrendPoint } from "@/components/dashboard/trend-chart";
import { CHIP } from "@/components/dashboard/stat-tile";
import type { OverviewPeriod } from "@/components/dashboard/periods";
import { PeriodPicker, useStoredPeriod } from "@/components/home/period-picker";
import {
  formatDayShort,
  formatEUR,
  inDateRange,
  overviewPeriodRange,
  previousPeriodRange,
} from "@/lib/data/format";
import { useOutgoingInvoices, useOverviewInvoices, usePeriodCommissionTotal } from "@/data";
import { COSTANALYSIS_SCOPE_ALL, useCostAnalysisScope } from "@/lib/data/use-bwa-scope";
import { PERMISSIONS } from "@/config/permissions";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * The three figures, each on its OWN period. The invoice cards carry their count under the sum,
 * so "how much" and "how many" live on one card instead of two.
 *
 * A card owns its range rather than inheriting one from the page, so "incoming volume this month"
 * can sit beside "gross profit this year" without either being wrong. React Query keys on the
 * range, so cards left on the same period share a single request: four cards on the default cost
 * one fetch, not four.
 *
 * THE DELTA IS NOT SEMANTIC COLOUR. Up is green only where up is genuinely better, which is why
 * `higherIsBetter` is per card: incoming volume up 40% painted green would congratulate the reader
 * on spending more. And no delta renders when the previous period is zero, because a percentage
 * against nothing is either infinite or meaningless and "+100%" reads as a real trend.
 */
type CardKey = "incoming" | "outgoing" | "grossProfit" | "commission";

const CARDS: {
  key: CardKey;
  icon: LucideIcon;
  to: string;
  iconTint: string;
  higherIsBetter: boolean;
}[] = [
  {
    key: "incoming",
    icon: FileText,
    to: "/incoming-invoices",
    iconTint: CHIP.brand,
    // Costs rising is not good news.
    higherIsBetter: false,
  },
  {
    key: "outgoing",
    icon: FileOutput,
    to: "/outgoing-invoices",
    iconTint: CHIP.neutral,
    higherIsBetter: true,
  },
  {
    key: "grossProfit",
    icon: BarChart3,
    to: "/reports",
    iconTint: CHIP.brand,
    higherIsBetter: true,
  },
  {
    key: "commission",
    icon: Handshake,
    to: "/commission-deals",
    iconTint: CHIP.brand,
    higherIsBetter: true,
  },
];

function dailyTrend(
  items: { date: string | null | undefined; amount: number }[],
  fromDate?: string | null,
  toDate?: string | null,
): TrendPoint[] {
  if (!fromDate || !toDate) return [];
  const start = Date.parse(`${fromDate}T00:00:00Z`);
  const end = Date.parse(`${toDate}T00:00:00Z`);
  const totalDays = Math.round((end - start) / 86_400_000) + 1;
  if (!Number.isFinite(totalDays) || totalDays <= 1) return [];
  const bucketCount = Math.min(60, totalDays);
  const bucketSize = Math.ceil(totalDays / bucketCount);
  const amounts = new Array(Math.ceil(totalDays / bucketSize)).fill(0);
  for (const item of items) {
    if (!item.date) continue;
    const offset = Math.round(
      (Date.parse(`${item.date.slice(0, 10)}T00:00:00Z`) - start) / 86_400_000,
    );
    if (offset < 0 || offset >= totalDays) continue;
    amounts[Math.floor(offset / bucketSize)] += item.amount;
  }
  return amounts.map((amount, i) => {
    const bucketDate = new Date(start + i * bucketSize * 86_400_000).toISOString().slice(0, 10);
    return { label: formatDayShort(bucketDate), amount };
  });
}

export function MoneyCards() {
  const { can } = useAuth();
  const canSeeRevenue = can(PERMISSIONS.reportsRevenueRead) && can(PERMISSIONS.pageReports);
  const canSeeCommission =
    can(PERMISSIONS.dealsCommissionRead) && can(PERMISSIONS.pageCommissionDeals);
  const cards = CARDS.filter(
    (c) =>
      (c.key !== "grossProfit" || canSeeRevenue) && (c.key !== "commission" || canSeeCommission),
  );
  return (
    <div className="grid h-full gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {cards.map((c) => (
        <MoneyCard key={c.key} config={c} />
      ))}
    </div>
  );
}

function MoneyCard({ config }: { config: (typeof CARDS)[number] }) {
  const { t } = useTranslation();
  const [period, setPeriod] = useStoredPeriod(`card.${config.key}`);
  const range = useMemo(
    () =>
      overviewPeriodRange(period.period, new Date(), {
        fromDate: period.fromDate,
        toDate: period.toDate,
      }),
    [period],
  );
  const before = useMemo(() => previousPeriodRange(range), [range]);

  const invoicesQ = useOverviewInvoices(range.fromDate, range.toDate);
  const invoicesBeforeQ = useOverviewInvoices(before.fromDate, before.toDate);
  const outgoingQ = useOutgoingInvoices();
  const costAnalysis = useCostAnalysisScope(
    useMemo(
      () => ({ ...COSTANALYSIS_SCOPE_ALL, fromDate: range.fromDate, toDate: range.toDate }),
      [range],
    ),
  );
  // Second scope for the period before, so gross profit can show the same trend as the invoice
  // cards. It shares the invoice cards' query cache, so this is not four more round trips.
  const costAnalysisBefore = useCostAnalysisScope(
    useMemo(
      () => ({ ...COSTANALYSIS_SCOPE_ALL, fromDate: before.fromDate, toDate: before.toDate }),
      [before],
    ),
  );
  const commissionQ = usePeriodCommissionTotal(range.fromDate, range.toDate);
  const commissionBeforeQ = usePeriodCommissionTotal(before.fromDate, before.toDate);

  // Issued only, for the count AND the sum: a draft was never sent and a voided one was cancelled,
  // so neither is money anybody owes.
  const outgoingRows = (fromDate?: string | null, toDate?: string | null) =>
    (outgoingQ.data ?? []).filter(
      (r) =>
        inDateRange(r.invoice_date, { fromDate: fromDate ?? null, toDate: toDate ?? null }) &&
        r.status !== "draft" &&
        r.status !== "voided",
    );
  const outgoingTotal = (fromDate?: string | null, toDate?: string | null) =>
    outgoingRows(fromDate, toDate).reduce((s, r) => s + (r.amount_gross ?? 0), 0);

  const rows = invoicesQ.data ?? [];
  const rowsBefore = invoicesBeforeQ.data ?? [];
  const value =
    config.key === "incoming"
      ? rows.reduce((s, r) => s + (r.amount_gross ?? 0), 0)
      : config.key === "outgoing"
        ? outgoingTotal(range.fromDate, range.toDate)
        : config.key === "commission"
          ? (commissionQ.data ?? 0)
          : (costAnalysis.rowByKey.get("gross_profit")?.amount ?? 0);

  // The sum answers "how much", the count answers "how many": both belong to the same card.
  const count =
    config.key === "incoming"
      ? rows.length
      : config.key === "outgoing"
        ? outgoingRows(range.fromDate, range.toDate).length
        : undefined;

  const previous =
    !before.fromDate || !before.toDate
      ? undefined
      : config.key === "incoming"
        ? rowsBefore.reduce((s, r) => s + (r.amount_gross ?? 0), 0)
        : config.key === "outgoing"
          ? outgoingTotal(before.fromDate, before.toDate)
          : config.key === "commission"
            ? commissionBeforeQ.data
            : (costAnalysisBefore.rowByKey.get("gross_profit")?.amount ?? undefined);

  const loading =
    config.key === "outgoing"
      ? outgoingQ.isLoading
      : config.key === "grossProfit"
        ? costAnalysis.isLoading
        : config.key === "commission"
          ? commissionQ.isLoading
          : invoicesQ.isLoading;

  const trendPoints = useMemo(() => {
    if (config.key === "incoming") {
      return dailyTrend(
        rows.map((r) => ({ date: r.document_date, amount: r.amount_gross ?? 0 })),
        range.fromDate,
        range.toDate,
      );
    }
    if (config.key === "outgoing") {
      return dailyTrend(
        outgoingRows(range.fromDate, range.toDate).map((r) => ({
          date: r.invoice_date,
          amount: r.amount_gross ?? 0,
        })),
        range.fromDate,
        range.toDate,
      );
    }
    return [];
  }, [config.key, rows, outgoingQ.data, range]);

  return (
    <KpiCard
      icon={config.icon}
      iconTint={config.iconTint}
      label={t(`home.money.${config.key}`)}
      to={config.to}
      loading={loading}
      value={formatEUR(value)}
      trend={
        trendPoints.length >= 2 ? (
          <TrendChart
            data={trendPoints}
            label={t(`home.money.${config.key}`)}
            color={config.key === "incoming" ? "var(--color-chart-1)" : "var(--color-chart-2)"}
            formatValue={formatEUR}
          />
        ) : undefined
      }
      delta={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          {count !== undefined && (
            <span className="text-[13px] font-medium tabular-nums text-muted-foreground">
              {t("home.money.count", { n: count })}
            </span>
          )}
          <Delta
            value={value}
            previous={previous}
            higherIsBetter={config.higherIsBetter}
            period={period.period}
          />
        </span>
      }
      headerRight={<PeriodPicker value={period} onChange={setPeriod} />}
    />
  );
}

function Delta({
  value,
  previous,
  higherIsBetter,
  period,
}: {
  value: number;
  previous?: number;
  higherIsBetter: boolean;
  period: OverviewPeriod;
}) {
  const { t } = useTranslation();
  if (previous === undefined || previous === 0) return null;
  const pct = ((value - previous) / Math.abs(previous)) * 100;
  if (!Number.isFinite(pct)) return null;
  const up = pct >= 0;
  const good = up === higherIsBetter;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "flex items-center gap-1 text-[13px] font-medium",
        good ? "text-success" : "text-danger",
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {t(`home.money.deltaBy.${period}`, { pct: `${up ? "+" : ""}${pct.toFixed(1)}` })}
    </span>
  );
}
