import assert from "node:assert/strict";
import { test } from "node:test";
import { numberProblem } from "./number-problem.ts";

test("an empty field is not a problem", () => {
  assert.equal(numberProblem("amount_net", null), null);
  assert.equal(numberProblem("vat_rate", null), null);
});

test("text that is not a number is refused", () => {
  assert.equal(numberProblem("amount_gross", Number.NaN), "notANumber");
  assert.equal(numberProblem("vat_rate", Number.NaN), "notANumber");
});

test("money must fit the column: under 10^12 and two decimals", () => {
  assert.equal(numberProblem("amount_net", 38.79), null);
  assert.equal(numberProblem("amount_net", -12.5), null);
  assert.equal(numberProblem("amount_net", 999999999999.99), null);
  assert.equal(numberProblem("amount_net", 99999999999.99), null);
  assert.equal(numberProblem("amount_net", 1234567.89), null);
  assert.equal(numberProblem("amount_net", 12.345), "tooManyDecimals");
  assert.equal(numberProblem("amount_net", 1e12), "tooLarge");
  assert.equal(numberProblem("amount_gross", -1e12), "tooLarge");
  assert.equal(numberProblem("amount_gross", 1e17), "tooLarge");
  assert.equal(numberProblem("vat_amount", 6.195), "tooManyDecimals");
  assert.equal(numberProblem("amount_net", 0.1 + 0.2), null);
});

test("percentages stay between 0 and 100", () => {
  assert.equal(numberProblem("vat_rate", 19), null);
  assert.equal(numberProblem("vat_rate", 0), null);
  assert.equal(numberProblem("vat_rate", 100), null);
  assert.equal(numberProblem("vat_rate", 250), "outOfRange");
  assert.equal(numberProblem("vat_rate", -1), "outOfRange");
  assert.equal(numberProblem("vat_deductible_pct", 100.5), "outOfRange");
});

test("other fields are not checked", () => {
  assert.equal(numberProblem("something_else", 1e30), null);
});

test("a percentage has at most two decimals", () => {
  assert.equal(numberProblem("vat_rate", 7.5), null);
  assert.equal(numberProblem("vat_rate", 7.555), "tooManyDecimals");
  assert.equal(numberProblem("vat_deductible_pct", 33.333), "tooManyDecimals");
  assert.equal(numberProblem("vat_deductible_pct", 100), null);
});
