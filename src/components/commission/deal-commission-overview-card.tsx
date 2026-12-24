import { Calculator, CheckCircle2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type {
  CommissionInvoiceDraft,
  CommissionResult,
  CommissionSide,
} from "@/kit/lib/commission";
import type { ReviewLine } from "@/kit/ui";
import { formatEUR } from "@/lib/data/format";
import { useTranslation } from "@/lib/i18n";
import { CommissionProblemList, CommissionReviewLineList } from "./commission-problem-list";
import type { DealTab } from "./deal-tabs";

const UNKNOWN_FIGURE = "—";

function euros(cents: number): string {
  return formatEUR(cents / 100);
}

function percent(value: number): string {
  return value.toLocaleString("de-DE", { maximumFractionDigits: 3 });
}

function figuresOf(invoices: CommissionInvoiceDraft[], hasProblems: boolean) {
  if (invoices.length === 0) {
    return hasProblems
      ? { net: UNKNOWN_FIGURE, vat: UNKNOWN_FIGURE, gross: UNKNOWN_FIGURE }
      : { net: formatEUR(0), vat: formatEUR(0), gross: formatEUR(0) };
  }
  const cents = invoices.reduce(
    (sum, invoice) => ({
      net: sum.net + invoice.totalNetCents,
      vat: sum.vat + invoice.totalVatCents,
      gross: sum.gross + invoice.totalGrossCents,
    }),
    { net: 0, vat: 0, gross: 0 },
  );
  return {
    net: formatEUR(cents.net / 100),
    vat: formatEUR(cents.vat / 100),
    gross: formatEUR(cents.gross / 100),
  };
}

const ROW_COLUMNS =
  "grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 @md:grid-cols-[minmax(0,1fr)_7rem_6rem_8rem]";

function FigureRow({
  label,
  figures,
  isTotal = false,
}: {
  label: string;
  figures: { net: string; vat: string; gross: string };
  isTotal?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={`${ROW_COLUMNS} items-baseline py-1 text-sm tabular-nums ${
        isTotal ? "mt-1 border-t border-border pt-2" : ""
      }`}
    >
      <span
        className={`order-1 min-w-0 break-words ${
          isTotal ? "font-semibold text-brand-dark" : "text-muted-foreground"
        }`}
      >
        {label}
      </span>
      <span
        className={`order-2 whitespace-nowrap text-right @md:order-4 ${
          isTotal ? "text-lg font-semibold text-brand-dark" : "font-medium text-foreground"
        }`}
      >
        {figures.gross}
      </span>
      <div className="order-3 col-span-2 flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground @md:contents">
        <span className="whitespace-nowrap @md:text-right">
          <span className="@md:hidden">{t("commissionDeals.overview.net")} </span>
          {figures.net}
        </span>
        <span className="whitespace-nowrap @md:text-right">
          <span className="@md:hidden">{t("commissionDeals.overview.vat")} </span>
          {figures.vat}
        </span>
      </div>
    </div>
  );
}

export function DealCommissionOverviewCard({
  result,
  customerName,
  onJumpToField,
  invoiced,
  reviewLines = [],
}: {
  result: CommissionResult;
  customerName: (customerId: string) => string | undefined;
  onJumpToField?: (tab: DealTab, id: string) => void;
  /** Once invoices already exist, "valid/invalid for creating invoices" no longer means
   *  anything — that already happened. Shows the figures only, no problems/valid messaging. */
  invoiced?: boolean;
  /** Nothing here blocks invoicing. The caller passes only the lines whose field it will let the
   *  reader edit, so a line never appears without a working way to act on it. */
  reviewLines?: readonly ReviewLine[];
}) {
  const { t } = useTranslation();
  const hasProblems = result.problems.length > 0;

  const invoicesOfSide = (side: CommissionSide) =>
    result.invoices.filter((invoice) => invoice.side === side);
  const buyerInvoices = invoicesOfSide("buyer");
  const sellerInvoices = invoicesOfSide("seller");
  const buyer = figuresOf(buyerInvoices, hasProblems);
  const seller = figuresOf(sellerInvoices, hasProblems);
  const total = figuresOf(result.invoices, hasProblems);

  const payerRows = (invoices: CommissionInvoiceDraft[]) =>
    invoices.length > 1 &&
    invoices.map((invoice) => (
      <div
        key={`${invoice.side}-${invoice.payerKey}`}
        className={`${ROW_COLUMNS} items-start py-1.5 pl-4 text-xs leading-snug text-muted-foreground`}
      >
        <div className="order-1 min-w-0 break-words">
          <span>
            {customerName(invoice.payerKey) ?? t("commissionDeals.drafts.unknownCustomer")}
          </span>{" "}
          <span className="tabular-nums">
            {t("commissionDeals.overview.payerShare", { share: percent(invoice.sharePercent) })}
          </span>
          {invoice.discountGrossCents > 0 && (
            <div className="tabular-nums text-muted-foreground/70">
              {t("commissionDeals.overview.payerDiscount", {
                amount: `−${euros(invoice.discountGrossCents)}`,
              })}
            </div>
          )}
        </div>
        <span className="order-2 whitespace-nowrap text-right tabular-nums @md:col-start-4">
          {euros(invoice.totalGrossCents)}
        </span>
      </div>
    ));

  return (
    <section
      data-tour="commission-calculation-content"
      className="rounded-xl border border-border bg-card p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-tint text-brand">
            <Calculator aria-hidden className="size-4" />
          </div>
          <h2 className="text-base font-semibold text-foreground">
            {t("commissionDeals.overview.title")}
          </h2>
        </div>
        <Badge variant="secondary" className="shrink-0">
          {t("commissionDeals.overview.countBadge", { count: result.invoices.length })}
        </Badge>
      </div>

      <div className="@container mt-3">
        <div className={`${ROW_COLUMNS} hidden pb-1 text-xs text-muted-foreground @md:grid`}>
          <span />
          <span className="text-right">{t("commissionDeals.overview.net")}</span>
          <span className="text-right">{t("commissionDeals.overview.vat")}</span>
          <span className="text-right">{t("commissionDeals.overview.gross")}</span>
        </div>
        <FigureRow label={t("commissionDeals.overview.buyerCommission")} figures={buyer} />
        {payerRows(buyerInvoices)}
        <FigureRow label={t("commissionDeals.overview.sellerCommission")} figures={seller} />
        {payerRows(sellerInvoices)}
        <FigureRow label={t("commissionDeals.overview.total")} figures={total} isTotal />
      </div>

      {invoiced ? null : hasProblems ? (
        <div className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2">
          <p className="text-xs font-medium text-destructive">
            {t("commissionDeals.overview.invalid", { count: result.problems.length })}
          </p>
          <CommissionProblemList
            problems={result.problems}
            onJumpToField={onJumpToField}
            className="mt-1.5"
          />
        </div>
      ) : (
        <div className="mt-3 flex items-center gap-2 border-t border-border pt-3 text-xs font-medium text-success">
          <CheckCircle2 aria-hidden className="size-4 shrink-0" />
          {t("commissionDeals.overview.valid")}
        </div>
      )}

      {reviewLines.length > 0 && (
        <div className="mt-3 border-t border-border pt-3">
          <p className="text-xs font-medium text-muted-foreground">
            {t("commissionDeals.review.notBlockingTitle")}
          </p>
          <CommissionReviewLineList
            lines={reviewLines}
            onJumpToField={onJumpToField}
            className="mt-1.5"
          />
        </div>
      )}
    </section>
  );
}
