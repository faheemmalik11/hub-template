import {
  hasAtMostDecimals,
  parseDecimalText,
  parsePercentText,
  type NumberLocale,
  currentNumberLocale,
} from "./decimal-input.ts";

export type AmountKind = "money" | "percent" | "integer";

export type AmountProblem =
  "notANumber" | "tooLarge" | "tooManyDecimals" | "negative" | "outOfRange" | "notWholeNumber";

export type AmountLimits = {
  allowNegative?: boolean;
  min?: number;
  max?: number;
  maxDecimals?: number;
};

export const MONEY_LIMIT = 1e12;
export const PAYOUT_AMOUNT_LIMITS: AmountLimits = { min: 0.01, max: 9_999_999_999.99 };
export const INTEGER_LIMIT = 1e9;

export function parseAmountText(
  kind: AmountKind,
  text: string,
  locale: NumberLocale = currentNumberLocale(),
): number | null {
  if (kind === "percent") return parsePercentText(text, locale);
  if (kind === "integer") {
    const trimmed = text.trim();
    if (trimmed === "") return null;
    return /^[0-9]+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
  }
  return parseDecimalText(text, locale);
}

export function amountProblem(
  kind: AmountKind,
  text: string,
  limits: AmountLimits = {},
  locale: NumberLocale = currentNumberLocale(),
): AmountProblem | null {
  const parsed = parseAmountText(kind, text, locale);
  if (parsed === null) return null;
  if (Number.isNaN(parsed)) return kind === "integer" ? "notWholeNumber" : "notANumber";

  if (kind === "percent") {
    if (!hasAtMostDecimals(parsed, limits.maxDecimals ?? 2)) return "tooManyDecimals";
    if (parsed < (limits.min ?? 0) || parsed > (limits.max ?? 100)) return "outOfRange";
    return null;
  }

  if (kind === "integer") {
    if (parsed > (limits.max ?? INTEGER_LIMIT)) return "tooLarge";
    if (limits.min !== undefined && parsed < limits.min) return "outOfRange";
    return null;
  }

  if (Math.abs(parsed) >= MONEY_LIMIT) return "tooLarge";
  if (!hasAtMostDecimals(parsed, limits.maxDecimals ?? 2)) return "tooManyDecimals";
  if (parsed < 0 && !limits.allowNegative) return "negative";
  if (limits.min !== undefined && parsed < limits.min) return "outOfRange";
  if (limits.max !== undefined && parsed > limits.max) return "outOfRange";
  return null;
}

export function amountProblemMessageKey(kind: AmountKind, problem: AmountProblem): string {
  const key =
    problem !== "outOfRange"
      ? problem
      : kind === "percent"
        ? "percentOutOfRange"
        : kind === "money"
          ? "moneyOutOfRange"
          : problem;
  return `amountField.problem.${key}`;
}
