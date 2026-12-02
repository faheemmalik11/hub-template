import type { CommissionResult } from "@/kit/lib/commission";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatEUR } from "@/lib/data/format";
import { useTranslation } from "@/lib/i18n";
import { ArrowRight, FileText } from "lucide-react";

function euros(cents: number): string {
  return formatEUR(cents / 100);
}

function percent(value: number): string {
  return value.toLocaleString("de-DE", { maximumFractionDigits: 3 });
}

export function DraftInvoicePreviewTeaser({
  result,
  customerName,
  onViewPreview,
}: {
  result: CommissionResult;
  customerName: (customerId: string) => string | undefined;
  onViewPreview: () => void;
}) {
  const { t } = useTranslation();

  const invoices = result.ok ? result.invoices : [];
  const first = invoices[0] ?? null;
  const totalGrossCents = invoices.reduce((sum, invoice) => sum + invoice.totalGrossCents, 0);

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center gap-2">
        <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-tint text-brand">
          <FileText aria-hidden className="size-4" />
        </div>
        <h3 className="text-sm font-medium text-foreground">
          {t("commissionDeals.draftsSummary.title")}
        </h3>
      </div>
      {first ? (
        <div className="mt-3 space-y-1 text-sm">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-medium text-foreground">
              {customerName(first.payerKey) ?? t("commissionDeals.drafts.unknownCustomer")}
            </span>
            <span className="text-xs text-muted-foreground">
              {t("commissionDeals.drafts.payerRole", {
                side: t(`commissionDeals.side.${first.side}`),
              })}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("commissionDeals.drafts.line")} ·{" "}
            {first.grossRatePercent === null
              ? t("commissionDeals.drafts.fixed")
              : t("commissionDeals.drafts.rate", { rate: percent(first.grossRatePercent) })}
          </p>
          <div className="flex justify-between border-t border-border pt-1 font-semibold tabular-nums text-foreground">
            <span>{t("commissionDeals.draftsSummary.invoiceAmount")}</span>
            <span>{euros(totalGrossCents)}</span>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">{t("commissionDeals.drafts.notReady")}</p>
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <span>
            <Button
              variant="link"
              size="sm"
              className="mt-2 h-auto p-0"
              onClick={onViewPreview}
              disabled={!first}
            >
              {t("commissionDeals.draftsSummary.viewAllInvoices")}
              <ArrowRight className="size-3.5" />
            </Button>
          </span>
        </TooltipTrigger>
        {!first && <TooltipContent>{t("commissionDeals.drafts.notReady")}</TooltipContent>}
      </Tooltip>
    </section>
  );
}
