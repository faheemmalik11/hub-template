import { parseDecimalText } from "../../../lib/data/decimal-input.ts";

export function parseDecimal(input: string): number | null {
  const value = parseDecimalText(input);
  return value === null || Number.isNaN(value) ? null : value;
}
