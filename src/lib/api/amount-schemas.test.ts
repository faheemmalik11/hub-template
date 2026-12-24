import assert from "node:assert/strict";
import { test } from "node:test";
import { moneyAmountSchema, percentSchema } from "./amount-schemas.ts";

test("money must be finite, under 10^12 and have at most two decimals", () => {
  assert.equal(moneyAmountSchema.safeParse(1234.56).success, true);
  assert.equal(moneyAmountSchema.safeParse(-12.5).success, true);
  assert.equal(moneyAmountSchema.safeParse(99999999999.99).success, true);
  assert.equal(moneyAmountSchema.safeParse(12.345).success, false);
  assert.equal(moneyAmountSchema.safeParse(1e12).success, false);
  assert.equal(moneyAmountSchema.safeParse(-1e12).success, false);
  assert.equal(moneyAmountSchema.safeParse(Number.NaN).success, false);
  assert.equal(moneyAmountSchema.safeParse(Number.POSITIVE_INFINITY).success, false);
});

test("a percentage runs from 0 to 100 with at most two decimals", () => {
  assert.equal(percentSchema.safeParse(0).success, true);
  assert.equal(percentSchema.safeParse(19).success, true);
  assert.equal(percentSchema.safeParse(7.5).success, true);
  assert.equal(percentSchema.safeParse(100).success, true);
  assert.equal(percentSchema.safeParse(-0.01).success, false);
  assert.equal(percentSchema.safeParse(100.01).success, false);
  assert.equal(percentSchema.safeParse(7.555).success, false);
});
