import { hasAtMostTwoDecimals } from "../../lib/data/decimal-input.ts";

export type NumberProblem = "notANumber" | "tooLarge" | "tooManyDecimals" | "outOfRange";

const MONEY_FIELDS = new Set(["amount_net", "amount_gross", "vat_amount"]);
const PERCENT_FIELDS = new Set(["vat_rate", "vat_deductible_pct"]);
const MONEY_LIMIT = 1e12;

export function numberProblem(field: string, parsed: number | null): NumberProblem | null {
  if (parsed === null) return null;
  if (Number.isNaN(parsed)) return "notANumber";
  if (MONEY_FIELDS.has(field)) {
    if (Math.abs(parsed) >= MONEY_LIMIT) return "tooLarge";
    if (!hasAtMostTwoDecimals(parsed)) return "tooManyDecimals";
  }
  if (PERCENT_FIELDS.has(field)) {
    if (parsed < 0 || parsed > 100) return "outOfRange";
    if (!hasAtMostTwoDecimals(parsed)) return "tooManyDecimals";
  }
  return null;
}
