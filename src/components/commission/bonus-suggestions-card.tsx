import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { dealFormOf, calculateDealForm } from "./deal-form";
import type { DealAnchor, DealTab } from "./deal-tabs";
import { FixLink } from "./fix-link";
import { UnsavedDealChangesNote } from "./unsaved-deal-changes-note";
import {
  useBonusSettings,
  useDealBonuses,
  useDealCommissionPaid,
  useDealReferrerBonus,
  useEmployees,
  useSuggestBonuses,
} from "@/data";
import type { BonusType, Deal } from "@/data";
import {
  suggestBonuses,
  type BonusBreakdownLine,
  type BonusRuleSettings,
  type BonusSuggestion,
} from "@/kit/lib/commission/bonuses";
import { errorText, formatEUR } from "@/lib/data/format";
import { useTranslation } from "@/lib/i18n";
import type { BonusWaitingFor } from "@/kit/lib/commission/bonuses";

function cents(euros: number): number {
  return Math.round(euros * 100);
}

const ANCHOR_FOR_WAITING_REASON: Partial<Record<BonusWaitingFor, DealAnchor>> = {
  broker: { tab: "ownership", id: "field-handled-by" },
  costs_closed: { tab: "ownership", id: "field-costs-closed" },
};

export function BonusSuggestionsCard({
  deal,
  unsavedChanges,
  onJumpToField,
}: {
  deal: Deal;
  unsavedChanges: boolean;
  onJumpToField?: (tab: DealTab, id: string) => void;
}) {
  const { t } = useTranslation();
  const settingsQ = useBonusSettings();
  const existingQ = useDealBonuses(deal.id);
  const paidQ = useDealCommissionPaid(deal.id);
  const referrerBonusQ = useDealReferrerBonus(deal.id);
  const employeesQ = useEmployees();
  const create = useSuggestBonuses(deal.id);

  if (!settingsQ.data || !existingQ.data || paidQ.data === undefined || referrerBonusQ.isPending) {
    return null;
  }
  const settings: BonusRuleSettings = {
    handoverBonusAmountCents: cents(settingsQ.data.handover_bonus_amount),
    followUpAmountCents: cents(settingsQ.data.follow_up_amount),
    ownLeadSharePercent: settingsQ.data.own_lead_share_percent,
    companyLeadSharePercent: settingsQ.data.company_lead_share_percent,
    personnelFlatCents: cents(settingsQ.data.personnel_flat_amount),
    companyLeadDeductsCosts: settingsQ.data.company_lead_deducts_costs,
    referrerReducesBrokerBasis: settingsQ.data.referrer_reduces_broker_basis,
  };
  const commission = calculateDealForm(dealFormOf(deal));
  const userIdByCrmExternalId = (externalId: string | null | undefined) =>
    externalId
      ? (employeesQ.data?.find((employee) => employee.crm_external_id === externalId)?.id ?? null)
      : null;
  const suggestions = suggestBonuses(
    {
      notarisedOn: deal.notarised_on,
      invoicesCreated: deal.status === "invoiced",
      ownLead: deal.own_lead,
      fromViewing: deal.from_viewing,
      handledBy: deal.handled_by,
      acquiredBy: deal.acquired_by,
      netCommissionCents: commission.ok
        ? commission.invoices.reduce((sum, invoice) => sum + invoice.totalNetCents, 0)
        : null,
      costsCents: deal.deal_costs.reduce((sum, cost) => sum + cents(cost.amount), 0),
      costsClosed: deal.costs_closed_at !== null,
      allCommissionInvoicesPaid: paidQ.data,
      referrerBonusCents: cents(referrerBonusQ.data?.amount ?? 0),
      commissionShareUserId: userIdByCrmExternalId(
        deal.property?.commission_share_user_external_id,
      ),
      commissionShareModel: deal.property?.commission_share_model ?? null,
      handoverBonusUserId: userIdByCrmExternalId(deal.property?.handover_bonus_user_external_id),
    },
    settings,
  );

  const nameOf = (userId: string | null) =>
    employeesQ.data?.find((employee) => employee.id === userId)?.name ??
    employeesQ.data?.find((employee) => employee.id === userId)?.email ??
    t("commissionDeals.bonuses.nobody");
  const existing = new Map(existingQ.data.map((bonus) => [bonus.bonus_type, bonus]));
  const breakdownText = (lines: BonusBreakdownLine[]) =>
    lines
      .map((line) =>
        t(`commissionDeals.bonuses.line.${line.label}`, {
          amount: formatEUR(line.cents / 100),
          percent: line.percent ?? 0,
        }),
      )
      .join(" · ");

  // A suggestion reaching "ready" never creates its broker_bonuses row by itself -- someone still
  // has to press Create. Deliberate: management keeps approving every bonus suggestion by hand,
  // not a missing automation.
  const createOne = (suggestion: BonusSuggestion) => {
    if (
      suggestion.state !== "ready" ||
      !suggestion.brokerUserId ||
      suggestion.amountCents === null
    ) {
      return;
    }
    create.mutate(
      [
        {
          brokerUserId: suggestion.brokerUserId,
          bonusType: suggestion.type as BonusType,
          earnedOn: suggestion.earnedOn ?? new Date().toISOString().slice(0, 10),
          amount: suggestion.amountCents / 100,
          note: breakdownText(suggestion.breakdown),
        },
      ],
      {
        onSuccess: () => toast.success(t("commissionDeals.bonuses.created")),
        onError: (error) =>
          toast.error(t("commissionDeals.bonuses.failed"), { description: errorText(error) }),
      },
    );
  };

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-foreground">
          {t("commissionDeals.bonuses.title")}
        </h2>
        <Badge variant="secondary">
          {t("commissionDeals.bonuses.countBadge", { count: suggestions.length })}
        </Badge>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{t("commissionDeals.bonuses.hint")}</p>
      {unsavedChanges && <UnsavedDealChangesNote />}
      <ul className="mt-3 space-y-3">
        {suggestions.map((suggestion) => {
          const done = existing.get(suggestion.type as BonusType);
          return (
            <li key={suggestion.type} className="rounded-lg border border-border/60 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-foreground">
                    {t(`brokerBonuses.types.${suggestion.type}`)}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {nameOf(suggestion.brokerUserId)}
                  </div>
                </div>
                <div className="text-right">
                  {suggestion.amountCents !== null && (
                    <div className="text-lg font-semibold tabular-nums text-foreground">
                      {formatEUR(suggestion.amountCents / 100)}
                    </div>
                  )}
                  <div className="mt-1">
                    {done ? (
                      <Badge variant="outline">
                        {t("commissionDeals.bonuses.created")} ·{" "}
                        {t(`brokerBonuses.status.${done.status}`)}
                      </Badge>
                    ) : suggestion.state === "ready" ? (
                      <div>
                        <Button
                          size="sm"
                          disabled={create.isPending || unsavedChanges}
                          onClick={() => createOne(suggestion)}
                        >
                          {t("commissionDeals.bonuses.create")}
                        </Button>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {t("commissionDeals.bonuses.createHint")}
                        </p>
                      </div>
                    ) : suggestion.state === "waiting" ? (
                      <span className="inline-flex items-center rounded-md bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning">
                        {t("commissionDeals.bonuses.notReady")}
                      </span>
                    ) : (
                      <Badge variant="outline">{t("commissionDeals.bonuses.noRemainder")}</Badge>
                    )}
                  </div>
                </div>
              </div>

              {suggestion.breakdown.length > 0 && (
                <div className="mt-3 border-t border-border pt-3">
                  <h3 className="text-xs font-semibold text-foreground">
                    {t("commissionDeals.bonuses.calculationTitle")}
                  </h3>
                  <dl className="mt-2 space-y-1.5">
                    {suggestion.breakdown.map((line) => (
                      <div key={line.label} className="flex items-center justify-between text-sm">
                        <dt className="text-muted-foreground">
                          {t(`commissionDeals.bonuses.rowLabel.${line.label}`)}
                        </dt>
                        <dd className="tabular-nums text-foreground">
                          {line.label === "share"
                            ? `${line.percent ?? 0} %`
                            : formatEUR(line.cents / 100)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {suggestion.amountCents !== null && (
                    <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
                      <span className="text-sm font-semibold text-foreground">
                        {t("commissionDeals.bonuses.yourBonus")}
                      </span>
                      <span className="text-base font-semibold tabular-nums text-success">
                        {formatEUR(suggestion.amountCents / 100)}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {suggestion.state === "waiting" && (
                <div className="mt-3 border-t border-border pt-3">
                  <h3 className="text-xs font-semibold text-foreground">
                    {t("commissionDeals.bonuses.waitingForTitle")}
                  </h3>
                  <ul className="mt-2 space-y-2">
                    {suggestion.waitingFor.map((reason) => {
                      const anchor = ANCHOR_FOR_WAITING_REASON[reason];
                      return (
                        <li key={reason} className="flex items-start gap-2">
                          <AlertTriangle
                            aria-hidden
                            className="mt-0.5 size-4 shrink-0 text-warning"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-foreground">
                              {t(`commissionDeals.bonuses.waitingForReason.${reason}`)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {t(`commissionDeals.bonuses.waitingFor.${reason}`)}
                            </p>
                            {anchor && onJumpToField && (
                              <FixLink onClick={() => onJumpToField(anchor.tab, anchor.id)} />
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {suggestion.state === "ready" && !done && (
                <div className="mt-3 flex items-center gap-2 border-t border-border pt-3 text-xs font-medium text-success">
                  <CheckCircle2 aria-hidden className="size-4 shrink-0" />
                  {t("commissionDeals.bonuses.allRequirementsMet")}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
