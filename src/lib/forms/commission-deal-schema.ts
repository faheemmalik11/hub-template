import { z } from "zod";
import type { DealForm, SideForm } from "@/components/commission/deal-form";
import { parseAmountText, type AmountKind } from "@/lib/data/amount-problem";
import { hasAtMostDecimals } from "@/lib/data/decimal-input";

type Translate = (key: string) => string;

const MAX_AMOUNT = 1_000_000_000;
const FIRST_YEAR = 2000;
const LAST_YEAR = 2100;

export const DEAL_NOTE_MAX_LENGTH = 2000;
export const DEAL_DISCOUNT_REASON_MAX_LENGTH = 500;
export const DEAL_COST_DESCRIPTION_MAX_LENGTH = 200;

export function isRealDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < FIRST_YEAR || year > LAST_YEAR) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

interface NumberRule {
  kind: AmountKind;
  min: number;
  minIsAllowed: boolean;
  max: number;
  maxDecimals: number;
  messages: { notANumber: string; range: string; decimals: string };
}

const optionalNumber = (rule: NumberRule) =>
  z.string().superRefine((raw, ctx) => {
    if (raw.trim() === "") return;
    const value = parseAmountText(rule.kind, raw.replace(/\s|€|%/g, ""));
    if (value === null || Number.isNaN(value))
      return ctx.addIssue({ code: "custom", message: rule.messages.notANumber });
    const belowMin = rule.minIsAllowed ? value < rule.min : value <= rule.min;
    if (belowMin || value > rule.max) {
      return ctx.addIssue({ code: "custom", message: rule.messages.range });
    }
    if (!hasAtMostDecimals(value, rule.maxDecimals)) {
      ctx.addIssue({ code: "custom", message: rule.messages.decimals });
    }
  });

const optionalDate = (message: string) =>
  z.string().superRefine((value, ctx) => {
    if (value.trim() !== "" && !isRealDate(value)) ctx.addIssue({ code: "custom", message });
  });

export function dealFormSchema(t: Translate) {
  const v = (key: string) => t(`commissionDeals.validation.${key}`);
  const money = (rangeKey: string, minIsAllowed = false) =>
    optionalNumber({
      kind: "money",
      min: 0,
      minIsAllowed,
      max: MAX_AMOUNT,
      maxDecimals: 2,
      messages: { notANumber: v("notANumber"), range: v(rangeKey), decimals: v("moneyDecimals") },
    });
  const percent = (rangeKey: string, max: number) =>
    optionalNumber({
      kind: "percent",
      min: 0,
      minIsAllowed: rangeKey === "vatRange",
      max,
      maxDecimals: 3,
      messages: { notANumber: v("notANumber"), range: v(rangeKey), decimals: v("percentDecimals") },
    });
  const text = (max: number, key: string) => z.string().max(max, v(key));

  const party = z.object({
    customerId: z.string(),
    share: percent("shareRange", 100),
    discount: money("discountRange", true),
    discountReason: text(DEAL_DISCOUNT_REASON_MAX_LENGTH, "discountReasonTooLong"),
  });
  const side = z.object({
    enabled: z.boolean(),
    feeKind: z.enum(["percent", "fixed"]),
    rate: percent("rateRange", 100),
    amount: money("feeAmountRange"),
    parties: z.array(party),
  });
  const cost = z.object({
    kind: z.string(),
    description: text(DEAL_COST_DESCRIPTION_MAX_LENGTH, "costDescriptionTooLong"),
    amount: money("costAmountRange"),
    incurredOn: optionalDate(v("dateInvalid")),
  });

  return z
    .object({
      notarisedOn: optionalDate(v("dateInvalid")),
      purchasePrice: money("priceRange"),
      purchasePriceDueDate: optionalDate(v("dateInvalid")),
      vatRate: percent("vatRange", 100),
      note: text(DEAL_NOTE_MAX_LENGTH, "noteTooLong"),
      costs: z.array(cost),
      buyer: side,
      seller: side,
    })
    .superRefine((form, ctx) => {
      const bothDatesFilled = isRealDate(form.notarisedOn) && isRealDate(form.purchasePriceDueDate);
      if (bothDatesFilled && form.purchasePriceDueDate < form.notarisedOn) {
        ctx.addIssue({
          code: "custom",
          path: ["purchasePriceDueDate"],
          message: v("dueBeforeNotary"),
        });
      }
    });
}

function enabledSideOnly(side: SideForm): SideForm {
  return side.enabled
    ? {
        ...side,
        rate: side.feeKind === "percent" ? side.rate : "",
        amount: side.feeKind === "fixed" ? side.amount : "",
      }
    : { ...side, rate: "", amount: "", parties: [] };
}

export function dealFormErrors(form: DealForm, t: Translate): Record<string, string> {
  const result = dealFormSchema(t).safeParse({
    ...form,
    buyer: enabledSideOnly(form.buyer),
    seller: enabledSideOnly(form.seller),
  });
  if (result.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join(".");
    if (!errors[key]) errors[key] = issue.message;
  }
  return errors;
}

export function sideErrorsOf(errors: Record<string, string>, side: "buyer" | "seller") {
  const prefix = `${side}.`;
  return Object.fromEntries(
    Object.entries(errors)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, message]) => [key.slice(prefix.length), message]),
  );
}
