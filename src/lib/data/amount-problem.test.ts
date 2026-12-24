import assert from "node:assert/strict";
import { test } from "node:test";
import { amountProblem } from "./amount-problem.ts";

test("money accepts German and plain writing and refuses the rest", () => {
  assert.equal(amountProblem("money", "1.234,56", {}, "de"), null);
  assert.equal(amountProblem("money", "1234.56", {}, "de"), null);
  assert.equal(amountProblem("money", "", {}, "de"), null);
  assert.equal(amountProblem("money", "12,345", {}, "de"), "tooManyDecimals");
  assert.equal(amountProblem("money", "1,2,3", {}, "de"), "notANumber");
  assert.equal(amountProblem("money", "1000000000000", {}, "de"), "tooLarge");
  assert.equal(amountProblem("money", "-5", {}, "de"), "negative");
  assert.equal(amountProblem("money", "-5", { allowNegative: true }, "de"), null);
});

test("money limits can be tighter than the default", () => {
  assert.equal(amountProblem("money", "0", { min: 0.01 }, "de"), "outOfRange");
  assert.equal(amountProblem("money", "50", { max: 40 }, "de"), "outOfRange");
  assert.equal(amountProblem("money", "40", { max: 40 }, "de"), null);
});

test("a dot with three digits follows the language", () => {
  assert.equal(amountProblem("money", "1.000", { max: 1000 }, "de"), null);
  assert.equal(amountProblem("money", "1.000", { max: 1 }, "en"), null);
  assert.equal(amountProblem("money", "1,000", { max: 1000 }, "en"), null);
  assert.equal(amountProblem("money", "1,000", { max: 1 }, "de"), null);
});

test("a percentage is 0 to 100 with at most two decimals", () => {
  assert.equal(amountProblem("percent", "19", {}, "de"), null);
  assert.equal(amountProblem("percent", "7,5", {}, "de"), null);
  assert.equal(amountProblem("percent", "7.500", {}, "de"), null);
  assert.equal(amountProblem("percent", "100", {}, "de"), null);
  assert.equal(amountProblem("percent", "100,01", {}, "de"), "outOfRange");
  assert.equal(amountProblem("percent", "-1", {}, "de"), "outOfRange");
  assert.equal(amountProblem("percent", "7,555", {}, "de"), "tooManyDecimals");
  assert.equal(amountProblem("percent", "abc", {}, "de"), "notANumber");
  assert.equal(amountProblem("percent", "50", { max: 40 }, "de"), "outOfRange");
});

test("a whole number has digits only", () => {
  assert.equal(amountProblem("integer", "30", {}, "de"), null);
  assert.equal(amountProblem("integer", "", {}, "de"), null);
  assert.equal(amountProblem("integer", "3,5", {}, "de"), "notWholeNumber");
  assert.equal(amountProblem("integer", "-1", {}, "de"), "notWholeNumber");
  assert.equal(amountProblem("integer", "5000000000", {}, "de"), "tooLarge");
  assert.equal(amountProblem("integer", "0", { min: 1 }, "de"), "outOfRange");
  assert.equal(amountProblem("integer", "400", { max: 365 }, "de"), "tooLarge");
});

test("rates can allow three decimals", () => {
  assert.equal(amountProblem("percent", "2,975", { maxDecimals: 3 }, "de"), null);
  assert.equal(amountProblem("percent", "2,9755", { maxDecimals: 3 }, "de"), "tooManyDecimals");
  assert.equal(amountProblem("percent", "2,975", {}, "de"), "tooManyDecimals");
});

test("junk text is never read as a number", () => {
  for (const text of ["1e5", "0x10", "5abc", "abc12", "Infinity"]) {
    assert.equal(amountProblem("money", text, {}, "de"), "notANumber", text);
    assert.equal(amountProblem("percent", text, {}, "de"), "notANumber", text);
    assert.equal(amountProblem("integer", text, {}, "de"), "notWholeNumber", text);
  }
});
