export type SuggestedBonusType =
  "notary" | "viewing_new_job" | "company_lead_share" | "own_job_share";

export interface BonusRuleSettings {
  handoverBonusAmountCents: number;
  followUpAmountCents: number;
  ownLeadSharePercent: number;
  companyLeadSharePercent: number;
  personnelFlatCents: number;
  companyLeadDeductsCosts: boolean;
  referrerReducesBrokerBasis: boolean;
}

export interface BonusDealFacts {
  notarisedOn: string | null;
  invoicesCreated: boolean;
  ownLead: boolean;
  fromViewing: boolean;
  handledBy: string | null;
  acquiredBy: string | null;
  netCommissionCents: number | null;
  costsCents: number;
  costsClosed: boolean;
  allCommissionInvoicesPaid: boolean;
  /** The deal's active (non-cancelled) referrer bonus, 0 when there is none. */
  referrerBonusCents: number;
  /** Set by hand in a connected CRM, on the property. Overrides who gets the internal share
   *  (own_job_share/company_lead_share) when not null; falls back to handledBy/acquiredBy.
   *  Optional: most clients have no such field to read this from. */
  commissionShareUserId?: string | null;
  /** Set by hand in a connected CRM, on the property. Overrides who gets the handover (notary)
   *  bonus when not null; falls back to handledBy/acquiredBy, same as commissionShareUserId.
   *  Optional, same reason. */
  handoverBonusUserId?: string | null;
}

export type BonusWaitingFor =
  "invoices_created" | "broker" | "commission" | "costs_closed" | "invoices_paid";

export type BonusSuggestion = {
  type: SuggestedBonusType;
  brokerUserId: string | null;
  earnedOn: string | null;
  amountCents: number | null;
  breakdown: BonusBreakdownLine[];
} & (
  | { state: "ready" }
  | { state: "waiting"; waitingFor: BonusWaitingFor[] }
  | { state: "no_remainder" }
);

export interface BonusBreakdownLine {
  label: "commission_net" | "costs" | "personnel_flat" | "referrer" | "share" | "fixed";
  cents: number;
  percent?: number;
}

function percentOf(cents: number, percent: number): number {
  return Math.round((cents * percent) / 100);
}

function paidOutAfterPayment(facts: BonusDealFacts): BonusWaitingFor[] {
  const waiting: BonusWaitingFor[] = [];
  if (!facts.costsClosed) waiting.push("costs_closed");
  if (!facts.allCommissionInvoicesPaid) waiting.push("invoices_paid");
  return waiting;
}

function suggestion(
  base: Pick<BonusSuggestion, "type" | "brokerUserId" | "earnedOn" | "amountCents" | "breakdown">,
  waitingFor: BonusWaitingFor[],
): BonusSuggestion {
  const waiting = [...waitingFor];
  if (!base.brokerUserId) waiting.unshift("broker");
  return waiting.length > 0
    ? { ...base, state: "waiting", waitingFor: waiting }
    : { ...base, state: "ready" };
}

export function suggestBonuses(
  facts: BonusDealFacts,
  settings: BonusRuleSettings,
): BonusSuggestion[] {
  const atInvoicesCreated: BonusWaitingFor[] = facts.invoicesCreated ? [] : ["invoices_created"];
  const atCommissionPaid: BonusWaitingFor[] = facts.allCommissionInvoicesPaid
    ? []
    : ["invoices_paid"];
  const result: BonusSuggestion[] = [];
  const handler = facts.handledBy ?? facts.acquiredBy;
  const shareRecipient = facts.commissionShareUserId ?? handler;
  const handoverRecipient = facts.handoverBonusUserId ?? handler;
  const referrerDeductionCents = settings.referrerReducesBrokerBasis ? facts.referrerBonusCents : 0;
  const referrerLine: BonusBreakdownLine[] =
    referrerDeductionCents > 0 ? [{ label: "referrer", cents: -referrerDeductionCents }] : [];

  if (facts.ownLead) {
    if (facts.netCommissionCents === null) {
      result.push(
        suggestion(
          {
            type: "own_job_share",
            brokerUserId: shareRecipient,
            earnedOn: null,
            amountCents: null,
            breakdown: [],
          },
          ["commission"],
        ),
      );
    } else {
      const commissionAfterReferrer = facts.netCommissionCents - referrerDeductionCents;
      const remainder = commissionAfterReferrer - facts.costsCents - settings.personnelFlatCents;
      const breakdown: BonusBreakdownLine[] = [
        { label: "commission_net", cents: facts.netCommissionCents },
        ...referrerLine,
        { label: "costs", cents: -facts.costsCents },
        { label: "personnel_flat", cents: -settings.personnelFlatCents },
        {
          label: "share",
          cents: percentOf(remainder, settings.ownLeadSharePercent),
          percent: settings.ownLeadSharePercent,
        },
      ];
      const base = {
        type: "own_job_share" as const,
        brokerUserId: shareRecipient,
        earnedOn: null,
        amountCents: remainder > 0 ? percentOf(remainder, settings.ownLeadSharePercent) : null,
        breakdown,
      };
      result.push(
        remainder > 0
          ? suggestion(base, paidOutAfterPayment(facts))
          : { ...base, state: "no_remainder" },
      );
    }
  } else {
    result.push(
      suggestion(
        {
          type: "notary",
          brokerUserId: handoverRecipient,
          earnedOn: facts.notarisedOn,
          amountCents: settings.handoverBonusAmountCents,
          breakdown: [{ label: "fixed", cents: settings.handoverBonusAmountCents }],
        },
        atCommissionPaid,
      ),
    );
  }

  if (facts.fromViewing) {
    result.push(
      suggestion(
        {
          type: "viewing_new_job",
          brokerUserId: handler,
          earnedOn: facts.notarisedOn,
          amountCents: settings.followUpAmountCents,
          breakdown: [{ label: "fixed", cents: settings.followUpAmountCents }],
        },
        atInvoicesCreated,
      ),
    );
  }

  const leadOwnerIsAnotherBroker =
    !facts.ownLead && facts.acquiredBy !== null && facts.acquiredBy !== handler;
  const leadShareRecipient = facts.commissionShareUserId ?? facts.acquiredBy;
  if (leadOwnerIsAnotherBroker) {
    if (facts.netCommissionCents === null) {
      result.push(
        suggestion(
          {
            type: "company_lead_share",
            brokerUserId: leadShareRecipient,
            earnedOn: null,
            amountCents: null,
            breakdown: [],
          },
          ["commission"],
        ),
      );
    } else {
      const commissionAfterReferrer = facts.netCommissionCents - referrerDeductionCents;
      const basis = settings.companyLeadDeductsCosts
        ? commissionAfterReferrer - facts.costsCents
        : commissionAfterReferrer;
      const share = percentOf(basis, settings.companyLeadSharePercent);
      const breakdown: BonusBreakdownLine[] = [
        { label: "commission_net", cents: facts.netCommissionCents },
        ...referrerLine,
        ...(settings.companyLeadDeductsCosts
          ? [{ label: "costs" as const, cents: -facts.costsCents }]
          : []),
        { label: "share", cents: share, percent: settings.companyLeadSharePercent },
      ];
      const base = {
        type: "company_lead_share" as const,
        brokerUserId: leadShareRecipient,
        earnedOn: null,
        amountCents: share > 0 ? share : null,
        breakdown,
      };
      result.push(
        share > 0
          ? suggestion(base, paidOutAfterPayment(facts))
          : { ...base, state: "no_remainder" },
      );
    }
  }

  return result;
}
