import assert from "node:assert/strict";
import { test } from "node:test";

import { computeCostAnalysisSkeleton } from "./bwa-skeleton.ts";

const items = [
  ["REVENUE", 1000],
  ["COGS_MATERIAL", 100],
  ["OTHER_OP_INCOME", 50],
  ["PERSONNEL", 200],
  ["OTHER_COSTS", 80],
  ["INTEREST_EXPENSE", 10],
  ["OTHER_NEUTRAL_EXPENSE", 5],
  ["INTEREST_INCOME", 30],
  ["OTHER_NEUTRAL_INCOME", 7],
  ["TAX_INCOME_EARNINGS", 40],
].map(([categoryCode, amount]) => ({
  categoryCode: categoryCode as string,
  amount: amount as number,
}));

function amountOf(rowKey: string) {
  const row = computeCostAnalysisSkeleton(items).rows.find((r) => r.key === rowKey);
  assert.ok(row);
  return row.amount;
}

test("operating gross profit is gross profit plus other operating income", () => {
  assert.equal(amountOf("gross_profit"), 900);
  assert.equal(amountOf("operating_gross_profit"), 950);
});

test("result before taxes adds interest and neutral items to the operating result", () => {
  assert.equal(amountOf("operating_result"), 670);
  assert.equal(amountOf("result_before_taxes"), 670 - 10 - 5 + 30 + 7);
});

test("preliminary result is the result before taxes less income tax", () => {
  assert.equal(amountOf("preliminary_result"), amountOf("result_before_taxes") - 40);
});

test("with nothing below the operating result the three results agree", () => {
  const plain = computeCostAnalysisSkeleton([
    { categoryCode: "REVENUE", amount: 500 },
    { categoryCode: "OTHER_COSTS", amount: 200 },
  ]);
  const byKey = new Map(plain.rows.map((r) => [r.key, r.amount]));
  assert.equal(byKey.get("operating_result"), 300);
  assert.equal(byKey.get("result_before_taxes"), 300);
  assert.equal(byKey.get("preliminary_result"), 300);
});

test("income lines of the neutral area add to the result and expense lines take away", async () => {
  const { signForRowKey } = await import("./bwa-skeleton.ts");
  const signed = (key: string, amount: number) => signForRowKey(key) * amount;
  const lines: [string, number][] = [
    ["other_op_income", 20],
    ["interest_expense", 10],
    ["other_neutral_expense", 5],
    ["interest_income", 30],
    ["other_neutral_income", 7],
    ["tax_income_earnings", 40],
  ];
  const netEffect = lines.reduce((n, [key, amount]) => n + signed(key, amount), 0);
  assert.equal(netEffect, 20 - 10 - 5 + 30 + 7 - 40);
});
