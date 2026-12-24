import { z } from "zod";
import { hasAtMostTwoDecimals } from "../data/decimal-input.ts";

const MONEY_LIMIT = 1e12;

export const moneyAmountSchema = z
  .number()
  .finite()
  .gt(-MONEY_LIMIT)
  .lt(MONEY_LIMIT)
  .refine(hasAtMostTwoDecimals, { message: "At most two decimal places" });

export const percentSchema = z
  .number()
  .finite()
  .min(0)
  .max(100)
  .refine(hasAtMostTwoDecimals, { message: "At most two decimal places" });
