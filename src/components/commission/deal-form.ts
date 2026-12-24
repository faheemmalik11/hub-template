import { calculateDealCommission } from "../../kit/lib/commission/calculate.ts";
import { parseAmountText, type AmountKind } from "../../lib/data/amount-problem.ts";
import { currentNumberLocale } from "../../lib/data/decimal-input.ts";
import type { CommissionResult, CommissionSide, SideFee } from "@/kit/lib/commission/types";
import type {
  Deal,
  DealCostInput,
  DealCostKind,
  DealInput,
  DealInvoiceInput,
  DealListRow,
  DealSide,
  DealSideInput,
  FeeKind,
} from "@/data/deals/deals";

export const SIDES: CommissionSide[] = ["buyer", "seller"];

export interface PartyForm {
  customerId: string;
  share: string;
  discount: string;
  discountReason: string;
}

export interface CostForm {
  kind: DealCostKind;
  description: string;
  amount: string;
  incurredOn: string;
}

export interface SideForm {
  enabled: boolean;
  feeKind: FeeKind;
  rate: string;
  amount: string;
  parties: PartyForm[];
}

export interface DealForm {
  companyId: string | null;
  notarisedOn: string;
  purchasePrice: string;
  purchasePriceDueDate: string;
  vatRate: string;
  note: string;
  acquiredBy: string | null;
  handledBy: string | null;
  ownLead: boolean;
  fromViewing: boolean;
  referrerCustomerId: string | null;
  costsClosed: boolean;
  readyForBookkeeping: boolean;
  costs: CostForm[];
  buyer: SideForm;
  seller: SideForm;
}

function parseTyped(kind: AmountKind, input: string): number | null {
  const compact = input.replace(/\s|€|%/g, "");
  const value = parseAmountText(kind, compact);
  return value === null || Number.isNaN(value) ? null : value;
}

export function parseDecimal(input: string): number | null {
  return parseTyped("money", input);
}

export function parsePercent(input: string): number | null {
  return parseTyped("percent", input);
}

export function formatDecimal(value: number | null | undefined): string {
  return value === null || value === undefined
    ? ""
    : value.toLocaleString(currentNumberLocale() === "en" ? "en-US" : "de-DE", {
        maximumFractionDigits: 3,
      });
}

/**
 * A CRM-imported deal's note starts as `note_key` instead of frozen prose, so it reads in the
 * viewer's own language until someone actually writes their own note over it (see `saveInputOf`
 * callers, which clear `note_key` the moment `note` itself changes).
 */
export function readDealNote(
  deal: Pick<Deal, "note" | "note_key" | "note_params">,
  t: (key: string, params?: Record<string, unknown>) => string,
): string {
  return deal.note_key
    ? t(`commissionDeals.autoNote.${deal.note_key}`, deal.note_params)
    : (deal.note ?? "");
}

function emptySide(enabled: boolean): SideForm {
  return {
    enabled,
    feeKind: "percent",
    rate: "",
    amount: "",
    parties: [],
  };
}

function sideFormOf(side: DealSide | undefined): SideForm {
  if (!side) return emptySide(false);
  const soleParty = side.deal_parties.length === 1;
  return {
    enabled: true,
    feeKind: side.fee_kind,
    rate: formatDecimal(side.fee_net_rate),
    amount: formatDecimal(side.fee_net_amount),
    parties: side.deal_parties.map((party) => ({
      customerId: party.customer_id,
      share: soleParty ? "100" : formatDecimal(party.share_percent),
      discount: party.discount_gross ? formatDecimal(party.discount_gross) : "",
      discountReason: party.discount_reason ?? "",
    })),
  };
}

export function dealFormOf(
  deal: Deal,
  t?: (key: string, params?: Record<string, unknown>) => string,
): DealForm {
  const sideOf = (side: CommissionSide) => deal.deal_sides.find((s) => s.side === side);
  const isNew = deal.deal_sides.length === 0;
  return {
    companyId: deal.company_id,
    notarisedOn: deal.notarised_on ?? "",
    purchasePrice: formatDecimal(deal.purchase_price),
    purchasePriceDueDate: deal.purchase_price_due_date ?? "",
    vatRate: formatDecimal(deal.vat_rate) || "19",
    note: t ? readDealNote(deal, t) : (deal.note ?? ""),
    acquiredBy: deal.acquired_by,
    handledBy: deal.handled_by,
    ownLead: deal.own_lead,
    fromViewing: deal.from_viewing,
    referrerCustomerId: deal.referrer_customer_id,
    costsClosed: deal.costs_closed_at !== null,
    readyForBookkeeping: deal.ready_for_bookkeeping_at !== null,
    costs: deal.deal_costs.map((cost) => ({
      kind: cost.kind,
      description: cost.description ?? "",
      amount: formatDecimal(cost.amount),
      incurredOn: cost.incurred_on ?? "",
    })),
    buyer: isNew ? emptySide(true) : sideFormOf(sideOf("buyer")),
    seller: isNew ? emptySide(true) : sideFormOf(sideOf("seller")),
  };
}

function cents(value: number | null): number | null {
  return value === null ? null : Math.round(value * 100);
}

function feeOf(side: SideForm): SideFee | null {
  if (side.feeKind === "percent") {
    const rate = parsePercent(side.rate);
    return rate === null ? null : { kind: "percent", netRatePercent: rate };
  }
  const amount = cents(parseDecimal(side.amount));
  return amount === null ? null : { kind: "fixed", netAmountCents: amount };
}

export function calculateDealForm(form: DealForm): CommissionResult {
  const sideInput = (side: SideForm) =>
    side.enabled
      ? {
          fee: feeOf(side),
          payers: side.parties
            .filter((party) => party.customerId)
            .map((party) => {
              const share = parsePercent(party.share);
              return {
                key: party.customerId,
                ...(share === null ? {} : { sharePercent: share }),
                discountGrossCents: cents(parseDecimal(party.discount)) ?? 0,
                discountReason: party.discountReason.trim() || undefined,
              };
            }),
        }
      : undefined;
  const result = calculateDealCommission({
    purchasePriceCents: cents(parseDecimal(form.purchasePrice)),
    vatRatePercent: parsePercent(form.vatRate) ?? 19,
    buyer: sideInput(form.buyer),
    seller: sideInput(form.seller),
  });

  if (form.notarisedOn.trim() === "") {
    const problems = [...result.problems, { side: null, problem: "notarised_on_missing" as const }];
    return { ...result, ok: false, problems };
  }
  return result;
}

function costInputsOf(form: DealForm): DealCostInput[] {
  return form.costs.flatMap((cost) => {
    const amount = parseDecimal(cost.amount);
    return amount === null || amount <= 0
      ? []
      : [
          {
            kind: cost.kind,
            description: cost.description.trim() || null,
            amount,
            incurred_on: cost.incurredOn || null,
          },
        ];
  });
}

export function saveInputOf(form: DealForm): {
  deal: DealInput;
  sides: DealSideInput[];
  costs: DealCostInput[];
} {
  return {
    costs: costInputsOf(form),
    deal: {
      company_id: form.companyId,
      notarised_on: form.notarisedOn || null,
      purchase_price: parseDecimal(form.purchasePrice),
      purchase_price_due_date: form.purchasePriceDueDate || null,
      vat_rate: parsePercent(form.vatRate) ?? 19,
      note: form.note.trim() || null,
      note_key: null,
      note_params: {},
      acquired_by: form.acquiredBy,
      handled_by: form.handledBy,
      own_lead: form.ownLead,
      from_viewing: form.fromViewing,
      referrer_customer_id: form.referrerCustomerId,
      costs_closed: form.costsClosed,
      ready_for_bookkeeping: form.readyForBookkeeping,
    },
    sides: SIDES.filter((side) => form[side].enabled).map((side) => {
      const sideForm = form[side];
      return {
        side,
        fee_kind: sideForm.feeKind,
        fee_net_rate: sideForm.feeKind === "percent" ? parsePercent(sideForm.rate) : null,
        fee_net_amount: sideForm.feeKind === "fixed" ? parseDecimal(sideForm.amount) : null,
        parties: sideForm.parties
          .filter((party) => party.customerId)
          .map((party) => ({
            customer_id: party.customerId,
            share_percent: parsePercent(party.share),
            discount_gross: parseDecimal(party.discount) ?? 0,
            discount_reason: party.discountReason.trim() || null,
          })),
      };
    }),
  };
}

export function dealGrossTotalCents(result: CommissionResult): number | null {
  return result.ok
    ? result.invoices.reduce((sum, invoice) => sum + invoice.totalGrossCents, 0)
    : null;
}

export function dealGrossTotalCentsOf(deal: DealListRow): number | null {
  const sideOf = (side: CommissionSide) => deal.deal_sides.find((s) => s.side === side);
  const feeOf = (side: DealListRow["deal_sides"][number]): SideFee | null =>
    side.fee_kind === "percent"
      ? side.fee_net_rate === null
        ? null
        : { kind: "percent", netRatePercent: side.fee_net_rate }
      : side.fee_net_amount === null
        ? null
        : { kind: "fixed", netAmountCents: Math.round(side.fee_net_amount * 100) };
  const sideInput = (side: DealListRow["deal_sides"][number] | undefined) =>
    side
      ? {
          fee: feeOf(side),
          payers: side.deal_parties.map((party) => ({
            key: party.customer_id,
            ...(party.share_percent === null ? {} : { sharePercent: party.share_percent }),
            discountGrossCents: Math.round(party.discount_gross * 100),
            discountReason: party.discount_reason?.trim() || undefined,
          })),
        }
      : undefined;
  const result = calculateDealCommission({
    purchasePriceCents: deal.purchase_price === null ? null : Math.round(deal.purchase_price * 100),
    vatRatePercent: deal.vat_rate,
    buyer: sideInput(sideOf("buyer")),
    seller: sideInput(sideOf("seller")),
  });
  return dealGrossTotalCents(result);
}

/** One row per paying deal_party, matched to the already-computed draft by side + customer. */
export function invoiceInputsOf(deal: Deal, result: CommissionResult): DealInvoiceInput[] {
  if (!result.ok) return [];
  return result.invoices.map((invoice) => {
    const side = deal.deal_sides.find((s) => s.side === invoice.side);
    const party = side?.deal_parties.find((p) => p.customer_id === invoice.payerKey);
    if (!party) {
      throw new Error(`invoiceInputsOf: no deal_party for ${invoice.side}/${invoice.payerKey}`);
    }
    return {
      deal_party_id: party.id,
      customer_id: party.customer_id,
      amount_net: invoice.totalNetCents / 100,
      amount_gross: invoice.totalGrossCents / 100,
    };
  });
}
