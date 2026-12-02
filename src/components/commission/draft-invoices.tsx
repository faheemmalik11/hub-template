import { AlertTriangle, CheckCircle2 } from "lucide-react";

import type { CommissionResult, CommissionSide } from "@/kit/lib/commission";
import { formatEUR } from "@/lib/data/format";
import { useTranslation } from "@/lib/i18n";
import { CommissionProblemList } from "./commission-problem-list";
import type { DealTab } from "./deal-tabs";

function euros(cents: number): string {
  return formatEUR(cents / 100);
}

function percent(value: number): string {
  return value.toLocaleString("de-DE", { maximumFractionDigits: 3 });
}

export function DraftInvoices({
  result,
  customerName,
  onJumpToField,
  invoiced,
}: {
  result: CommissionResult;
  customerName: (customerId: string) => string | undefined;
  onJumpToField?: (tab: DealTab, id: string) => void;
  /** Once invoices already exist, there's nothing left to validate before creating them — show
   *  the invoice list as a historical record instead of a validation problems box. */
  invoiced?: boolean;
}) {
  const { t } = useTranslation();
  const sideName = (side: CommissionSide | null) => (side ? t(`commissionDeals.side.${side}`) : "");

  if (!result.ok && !invoiced) {
    return (
      <div className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2">
        <div className="flex items-start gap-2">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-foreground">
              {t("commissionDeals.problems.title")}
            </p>
            <CommissionProblemList
              problems={result.problems}
              onJumpToField={onJumpToField}
              className="mt-2"
            />
          </div>
        </div>
      </div>
    );
  }

  const sum = result.invoices.reduce((total, invoice) => total + invoice.totalGrossCents, 0);
  return (
    <div className="space-y-3">
      {!invoiced && (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
          <CheckCircle2 aria-hidden className="size-3.5 shrink-0" />
          {t("commissionDeals.drafts.notCreatedYet")}
        </span>
      )}
      {result.invoices.map((invoice) => (
        <article
          key={`${invoice.side}-${invoice.payerKey}`}
          className="rounded-lg border border-border p-4"
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-medium text-foreground">
              {customerName(invoice.payerKey) ?? t("commissionDeals.drafts.unknownCustomer")}
            </span>
            <span className="text-xs text-muted-foreground">
              {t("commissionDeals.drafts.payerRole", { side: sideName(invoice.side) })}
            </span>
          </div>
          <div className="mt-2 text-sm text-muted-foreground">
            {t("commissionDeals.drafts.line")} ·{" "}
            {invoice.grossRatePercent === null
              ? t("commissionDeals.drafts.fixed")
              : t("commissionDeals.drafts.rate", { rate: percent(invoice.grossRatePercent) })}
            {invoice.sharePercent < 100 && (
              <div>
                {t("commissionDeals.drafts.share", {
                  share: percent(invoice.sharePercent),
                  total: euros(invoice.sideNetCents),
                })}
              </div>
            )}
          </div>
          <dl className="mt-3 space-y-1 text-sm tabular-nums">
            {invoice.discountGrossCents > 0 && (
              <>
                <div className="flex justify-between">
                  <dt>{t("commissionDeals.drafts.subtotal")}</dt>
                  <dd>{euros(invoice.lineGrossCents)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>
                    {t("commissionDeals.drafts.discount")}
                    {invoice.discountReason && ` (${invoice.discountReason})`}
                  </dt>
                  <dd>−{euros(invoice.discountGrossCents)}</dd>
                </div>
              </>
            )}
            <div className="flex justify-between border-t border-border pt-1 text-base font-semibold text-foreground">
              <dt>{t("commissionDeals.drafts.total")}</dt>
              <dd>{euros(invoice.totalGrossCents)}</dd>
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
              <dt>{t("commissionDeals.drafts.net")}</dt>
              <dd>{euros(invoice.totalNetCents)}</dd>
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
              <dt>{t("commissionDeals.drafts.vat")}</dt>
              <dd>{euros(invoice.totalVatCents)}</dd>
            </div>
          </dl>
        </article>
      ))}
      {result.invoices.length > 1 && (
        <div className="flex justify-between border-t border-border pt-3 text-sm font-semibold text-foreground">
          <span>{t("commissionDeals.drafts.sum")}</span>
          <span className="tabular-nums">{euros(sum)}</span>
        </div>
      )}
    </div>
  );
}
