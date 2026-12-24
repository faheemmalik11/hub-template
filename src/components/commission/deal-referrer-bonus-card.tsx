import { amountProblem, parseAmountText, PAYOUT_AMOUNT_LIMITS } from "@/lib/data/amount-problem";
import { formatDecimalInput } from "@/lib/data/decimal-input";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AmountInput } from "@/components/ui/amount-input";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { UnsavedDealChangesNote } from "./unsaved-deal-changes-note";
import {
  useBonusSettings,
  useCancelReferrerBonus,
  useCreateReferrerCreditNote,
  useCustomer,
  useDealReferrerBonus,
  useMarkReferrerBonusAwaitingBankDetails,
  useMarkReferrerBonusPaid,
  useOutgoingInvoices,
  useReferrerBonusTier,
  useSetReferrerBonusTurnoverAnswer,
  useSuggestReferrerBonus,
} from "@/data";
import type { BonusSettings, Deal, DealStage } from "@/data";
import { errorText, formatEUR } from "@/lib/data/format";
import type { OutgoingInvoice } from "@/lib/data/types";
import { useTranslation } from "@/lib/i18n";

function tierAmountOf(settings: BonusSettings, tier: number): number {
  if (tier <= 1) return settings.referrer_tier1_amount;
  if (tier === 2) return settings.referrer_tier2_amount;
  if (tier === 3) return settings.referrer_tier3_amount;
  return settings.referrer_tier4plus_amount;
}

function dealStageReached(deal: Deal, invoices: OutgoingInvoice[], stage: DealStage): boolean {
  if (stage === "notarised") return !!deal.notarised_on;
  if (stage === "invoiced") return deal.status === "invoiced";
  const commissionInvoices = invoices.filter((invoice) => invoice.kind === "commission");
  return (
    commissionInvoices.length > 0 &&
    commissionInvoices.every((invoice) => invoice.status === "paid")
  );
}

// The "yes" branch now builds a fully compliant document (line items, tax breakdown, the referrer's
// own tax number, a sequential number), but nothing renders it as a document a referrer could
// actually be handed -- stays off until that exists.
const CREDIT_NOTE_CREATION_ENABLED = false;

export function DealReferrerBonusCard({
  deal,
  unsavedChanges,
}: {
  deal: Deal;
  unsavedChanges: boolean;
}) {
  const { t } = useTranslation();
  const referrerCustomerId = deal.referrer_customer_id;
  const earnedOn = deal.notarised_on;
  const settingsQ = useBonusSettings();
  const referrerQ = useCustomer(referrerCustomerId ?? "");
  const bonusQ = useDealReferrerBonus(deal.id);
  const tierQ = useReferrerBonusTier(referrerCustomerId, earnedOn);
  const suggest = useSuggestReferrerBonus(deal.id);
  const markAwaitingBankDetails = useMarkReferrerBonusAwaitingBankDetails(deal.id);
  const markPaid = useMarkReferrerBonusPaid(deal.id);
  const setTurnoverAnswer = useSetReferrerBonusTurnoverAnswer(deal.id);
  const cancel = useCancelReferrerBonus(deal.id);
  const invoicesQ = useOutgoingInvoices({ dealId: deal.id });
  const createCreditNote = useCreateReferrerCreditNote(deal.id);

  const [amount, setAmount] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  if (!referrerCustomerId) return null;
  if (!settingsQ.data || bonusQ.data === undefined) return null;

  const bonus = bonusQ.data;
  const hubTier = tierQ.data;
  if (!bonus && earnedOn && hubTier === undefined) return null;
  const crmTier = deal.property?.referrer_tier_from_crm ?? null;
  const tier = crmTier ?? hubTier;
  const tierFromCrm = crmTier !== null;
  const tierOverridesHub = tierFromCrm && hubTier !== undefined && crmTier !== hubTier;
  const suggestedAmount = tierAmountOf(settingsQ.data, tier ?? 1);
  const hubSuggestedAmount =
    hubTier !== undefined ? tierAmountOf(settingsQ.data, hubTier) : undefined;
  const creditNote = (invoicesQ.data ?? []).find((invoice) => invoice.kind === "referral_credit");
  const payoutStageReached = dealStageReached(
    deal,
    invoicesQ.data ?? [],
    settingsQ.data.referrer_payout_timing,
  );
  const turnoverQuestionAnswered = bonus?.has_other_business_turnover !== null;
  const markPaidDisabledReason = !turnoverQuestionAnswered
    ? "turnoverQuestionUnanswered"
    : !payoutStageReached
      ? settingsQ.data.referrer_payout_timing
      : null;

  const create = () => {
    const amountText = amount ?? formatDecimalInput(suggestedAmount, 2);
    if (!amountText.trim()) {
      toast.error(t("amountField.problem.required"));
      return;
    }
    const parsedAmount = parseAmountText("money", amountText) ?? Number.NaN;
    if (
      !Number.isFinite(parsedAmount) ||
      amountProblem("money", amountText, PAYOUT_AMOUNT_LIMITS) ||
      !earnedOn ||
      tier === undefined
    )
      return;
    suggest.mutate(
      { referrerCustomerId, tier, amount: parsedAmount, earnedOn },
      {
        onSuccess: () => toast.success(t("commissionDeals.referrerBonus.created")),
        onError: (error) =>
          toast.error(t("commissionDeals.referrerBonus.failed"), { description: errorText(error) }),
      },
    );
  };

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="text-base font-semibold text-foreground">
        {t("commissionDeals.referrerBonus.title")}
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        {t("commissionDeals.referrerBonus.hint", { name: referrerQ.data?.name ?? "…" })}
      </p>

      {!bonus ? (
        <div className="mt-3 space-y-2">
          {!earnedOn ? (
            <p className="text-sm text-muted-foreground">
              {t("commissionDeals.referrerBonus.needsNotaryDate")}
            </p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {t(
                  tierFromCrm
                    ? "commissionDeals.referrerBonus.tierFromCrmNote"
                    : "commissionDeals.referrerBonus.tierNote",
                  { tier, amount: formatEUR(suggestedAmount) },
                )}
              </p>
              {tierOverridesHub && hubSuggestedAmount !== undefined && (
                <p className="text-xs text-muted-foreground">
                  {t("commissionDeals.referrerBonus.hubWouldCalculate")}{" "}
                  <span className="line-through">
                    {t("commissionDeals.referrerBonus.tierNote", {
                      tier: hubTier,
                      amount: formatEUR(hubSuggestedAmount),
                    })}
                  </span>
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <AmountInput
                  className="w-32"
                  limits={PAYOUT_AMOUNT_LIMITS}
                  value={amount ?? formatDecimalInput(suggestedAmount, 2)}
                  onValueChange={setAmount}
                  placeholder={t("commissionDeals.referrerBonus.amount")}
                  aria-label={t("commissionDeals.referrerBonus.amount")}
                />
                <Button size="sm" disabled={suggest.isPending || unsavedChanges} onClick={create}>
                  {t("commissionDeals.referrerBonus.create")}
                </Button>
              </div>
            </>
          )}
          {unsavedChanges && <UnsavedDealChangesNote />}
        </div>
      ) : (
        <div className="mt-3 rounded-lg border border-border/60 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-medium">{referrerQ.data?.name}</div>
              <div className="text-xs text-muted-foreground">
                {t("commissionDeals.referrerBonus.tierLabel", { tier: bonus.tier })}
              </div>
            </div>
            <div className="text-right">
              <div className="text-sm font-semibold tabular-nums">{formatEUR(bonus.amount)}</div>
              <Badge variant={bonus.status === "paid" ? "outline" : "secondary"}>
                {t(`commissionDeals.referrerBonus.status.${bonus.status}`)}
              </Badge>
            </div>
          </div>
          {bonus.status === "suggested" && !cancelling && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                disabled={markAwaitingBankDetails.isPending}
                onClick={() =>
                  markAwaitingBankDetails.mutate(bonus.id, {
                    onSuccess: () =>
                      toast.success(t("commissionDeals.referrerBonus.markedAwaitingBankDetails")),
                    onError: (error) =>
                      toast.error(t("commissionDeals.referrerBonus.failed"), {
                        description: errorText(error),
                      }),
                  })
                }
              >
                {t("commissionDeals.referrerBonus.markAwaitingBankDetails")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setCancelling(true)}>
                {t("commissionDeals.referrerBonus.cancel")}
              </Button>
            </div>
          )}
          {bonus.status === "awaiting_bank_details" && !cancelling && !turnoverQuestionAnswered && (
            <div className="mt-3 space-y-2 rounded-lg border border-border bg-muted/40 p-3">
              <p className="text-sm font-medium text-foreground">
                {t("commissionDeals.referrerBonus.turnoverQuestion")}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("commissionDeals.referrerBonus.turnoverQuestionHint")}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={setTurnoverAnswer.isPending}
                  onClick={() =>
                    setTurnoverAnswer.mutate(
                      { id: bonus.id, hasOtherBusinessTurnover: false },
                      {
                        onError: (error) =>
                          toast.error(t("commissionDeals.referrerBonus.failed"), {
                            description: errorText(error),
                          }),
                      },
                    )
                  }
                >
                  {t("commissionDeals.referrerBonus.turnoverQuestionNo")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={setTurnoverAnswer.isPending}
                  onClick={() =>
                    setTurnoverAnswer.mutate(
                      { id: bonus.id, hasOtherBusinessTurnover: true },
                      {
                        onError: (error) =>
                          toast.error(t("commissionDeals.referrerBonus.failed"), {
                            description: errorText(error),
                          }),
                      },
                    )
                  }
                >
                  {t("commissionDeals.referrerBonus.turnoverQuestionYes")}
                </Button>
              </div>
            </div>
          )}
          {bonus.status === "awaiting_bank_details" && !cancelling && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <Button
                      size="sm"
                      disabled={markPaid.isPending || !!markPaidDisabledReason}
                      onClick={() =>
                        markPaid.mutate(bonus.id, {
                          onSuccess: () =>
                            toast.success(t("commissionDeals.referrerBonus.markedPaid")),
                          onError: (error) =>
                            toast.error(t("commissionDeals.referrerBonus.failed"), {
                              description: errorText(error),
                            }),
                        })
                      }
                    >
                      {t("commissionDeals.referrerBonus.markPaid")}
                    </Button>
                  </span>
                </TooltipTrigger>
                {markPaidDisabledReason && (
                  <TooltipContent>
                    {markPaidDisabledReason === "turnoverQuestionUnanswered"
                      ? t("commissionDeals.referrerBonus.turnoverQuestionRequired")
                      : t(
                          `commissionDeals.referrerBonus.payoutStageNotReached.${markPaidDisabledReason}`,
                        )}
                  </TooltipContent>
                )}
              </Tooltip>
              <Button size="sm" variant="outline" onClick={() => setCancelling(true)}>
                {t("commissionDeals.referrerBonus.cancel")}
              </Button>
            </div>
          )}
          {(bonus.status === "suggested" || bonus.status === "awaiting_bank_details") &&
            cancelling && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Input
                  className="min-w-48 flex-1"
                  value={cancelReason}
                  onChange={(event) => setCancelReason(event.target.value)}
                  placeholder={t("commissionDeals.referrerBonus.cancelReason")}
                  aria-label={t("commissionDeals.referrerBonus.cancelReason")}
                />
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={cancel.isPending}
                  onClick={() =>
                    cancel.mutate(
                      { id: bonus.id, reason: cancelReason.trim() || null },
                      {
                        onSuccess: () => setCancelling(false),
                        onError: (error) =>
                          toast.error(t("commissionDeals.referrerBonus.failed"), {
                            description: errorText(error),
                          }),
                      },
                    )
                  }
                >
                  {t("commissionDeals.referrerBonus.confirmCancel")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setCancelling(false)}>
                  {t("commissionDeals.referrerBonus.keepCancel")}
                </Button>
              </div>
            )}
          {bonus.status === "paid" && !creditNote && (
            <div className="mt-3">
              <Button
                size="sm"
                disabled={!CREDIT_NOTE_CREATION_ENABLED || createCreditNote.isPending}
                onClick={() =>
                  createCreditNote.mutate(bonus.id, {
                    onSuccess: () =>
                      toast.success(t("commissionDeals.referrerBonus.creditNoteCreated")),
                    onError: (error) =>
                      toast.error(t("commissionDeals.referrerBonus.failed"), {
                        description: errorText(error),
                      }),
                  })
                }
              >
                {t("commissionDeals.referrerBonus.createCreditNote")}
              </Button>
              {!CREDIT_NOTE_CREATION_ENABLED && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {t("commissionDeals.referrerBonus.creditNoteDisabled")}
                </p>
              )}
            </div>
          )}
          {bonus.status === "paid" && creditNote && (
            <p className="mt-3 text-xs text-muted-foreground">
              {t("commissionDeals.referrerBonus.creditNoteNote")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
