import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  chartAccountsSearchFilter,
  planChartImport,
  planCategoryImport,
  type ChartAccountInput,
} from "./chart-of-accounts-plan.ts";

const row = (
  account_number: string,
  category_id = "c1",
  direction: "incoming" | "outgoing" = "incoming",
): ChartAccountInput => ({
  account_number,
  category_id,
  direction,
});

describe("planChartImport", () => {
  it("inserts new accounts and updates the ones already mapped", () => {
    const plan = planChartImport(
      [{ id: "a", account_number: "4120", direction: "incoming" }],
      [row("4120", "c2"), row("4400")],
    );
    assert.deepEqual(plan.updates, [{ id: "a", row: row("4120", "c2") }]);
    assert.deepEqual(plan.inserts, [row("4400")]);
  });

  it("keeps the last row when the file repeats an account", () => {
    const plan = planChartImport([], [row("4120", "c1"), row("4120", "c2")]);
    assert.deepEqual(plan.inserts, [row("4120", "c2")]);
  });

  it("treats the same account in another direction as a different account", () => {
    const plan = planChartImport(
      [{ id: "a", account_number: "4120", direction: "incoming" }],
      [row("4120", "c1", "outgoing")],
    );
    assert.deepEqual(plan.updates, []);
    assert.equal(plan.inserts.length, 1);
  });

  it("drops blank account numbers and trims the rest", () => {
    const plan = planChartImport([], [row("  "), row(" 4120 ")]);
    assert.deepEqual(plan.inserts, [row("4120")]);
  });
});

describe("chartAccountsSearchFilter", () => {
  it("returns nothing for a blank search", () => {
    assert.equal(chartAccountsSearchFilter("   ", ["x"]), null);
  });

  it("searches account, name, note and the matching categories", () => {
    assert.equal(
      chartAccountsSearchFilter("rent", ["c1", "c2"]),
      'account_number.ilike."%rent%",account_name.ilike."%rent%",note.ilike."%rent%",category_id.in.(c1,c2)',
    );
  });

  it("leaves out the category part when no category matches", () => {
    assert.ok(!chartAccountsSearchFilter("41", [])?.includes("category_id"));
  });

  it("keeps commas and brackets inside the quoted pattern and removes quotes and backslashes", () => {
    const filter = chartAccountsSearchFilter('a,b)"\\', []);
    assert.ok(filter?.includes('"%a,b)%"'));
  });
});

describe("planCategoryImport", () => {
  it("updates the row that already holds the category and direction, whatever its account", () => {
    const plan = planCategoryImport(
      [{ id: "a", category_id: "c1", direction: "incoming" }],
      [row("4999", "c1"), row("4400", "c2")],
    );
    assert.deepEqual(plan.updates, [{ id: "a", row: row("4999", "c1") }]);
    assert.deepEqual(plan.inserts, [row("4400", "c2")]);
  });

  it("keeps the last row when the file repeats a category and direction", () => {
    const plan = planCategoryImport([], [row("4120", "c1"), row("4130", "c1")]);
    assert.deepEqual(plan.inserts, [row("4130", "c1")]);
  });

  it("treats the same category in another direction as a different row", () => {
    const plan = planCategoryImport(
      [{ id: "a", category_id: "c1", direction: "incoming" }],
      [row("4120", "c1", "outgoing")],
    );
    assert.deepEqual(plan.updates, []);
    assert.equal(plan.inserts.length, 1);
  });
});
