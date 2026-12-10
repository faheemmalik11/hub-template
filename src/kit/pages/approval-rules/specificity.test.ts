import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { winReason, loseReason } from "./specificity.ts";
import type { ApprovalRuleView, DimensionKey } from "../../adapters/approval-rules.ts";

const ALL_DIMENSIONS: DimensionKey[] = ["supplier", "businessLine", "property", "company"];

function rule(overrides: Partial<ApprovalRuleView> & { id: string }): ApprovalRuleView {
  return {
    scope: {},
    minAmount: 0,
    steps: [],
    isActive: true,
    createdAt: "2026-01-01T00:00:00Z",
    note: null,
    ...overrides,
  };
}

describe("winReason", () => {
  test("a rule with no pinned dimensions and no amount threshold is a catch-all", () => {
    const catchAll = rule({ id: "catch-all" });
    assert.deepEqual(winReason(catchAll, ALL_DIMENSIONS), { kind: "catchAll" });
  });

  test("names the dimensions a scoped rule pins", () => {
    const telekom = rule({ id: "telekom", scope: { supplier: "sup-telekom", company: "co-iv0" } });
    assert.deepEqual(winReason(telekom, ALL_DIMENSIONS), {
      kind: "dimensions",
      dimensions: ["supplier", "company"],
      hasAmountThreshold: false,
    });
  });

  test("a rule pinning nothing but with a minimum amount wins by amount threshold", () => {
    const highValue = rule({ id: "high-value", minAmount: 5000 });
    assert.deepEqual(winReason(highValue, ALL_DIMENSIONS), { kind: "amountThreshold" });
  });
});

describe("loseReason", () => {
  test("a less specific rule loses because the winner also pins an extra dimension", () => {
    const winner = rule({
      id: "winner",
      scope: { supplier: "sup-telekom", company: "co-iv0" },
    });
    const loser = rule({ id: "loser", scope: { supplier: "sup-telekom" } });
    assert.deepEqual(loseReason(winner, loser, ALL_DIMENSIONS), {
      kind: "dimensions",
      dimensions: ["company"],
    });
  });

  test("a rule with the same scope but a lower minimum amount loses to the higher one", () => {
    const winner = rule({ id: "winner", scope: { company: "co-iv0" }, minAmount: 5000 });
    const loser = rule({ id: "loser", scope: { company: "co-iv0" }, minAmount: 1000 });
    assert.deepEqual(loseReason(winner, loser, ALL_DIMENSIONS), { kind: "amountThreshold" });
  });

  test("equally specific rules lose only on recency", () => {
    const winner = rule({
      id: "winner",
      scope: { supplier: "sup-telekom" },
      createdAt: "2026-06-01T00:00:00Z",
    });
    const loser = rule({
      id: "loser",
      scope: { supplier: "sup-telekom" },
      createdAt: "2026-01-01T00:00:00Z",
    });
    assert.deepEqual(loseReason(winner, loser, ALL_DIMENSIONS), { kind: "recency" });
  });
});
