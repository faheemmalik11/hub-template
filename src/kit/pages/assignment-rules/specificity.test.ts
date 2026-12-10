import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  matchesQuery,
  pickWinner,
  ruleSpecificity,
  orderRules,
  findScopeTwin,
  winReason,
  loseReason,
} from "./specificity.ts";
import type {
  AssignmentRuleView,
  AssignmentRuleQuery,
  DimensionKey,
} from "../../adapters/assignment-rules.ts";

const ALL_DIMENSIONS: DimensionKey[] = ["supplier", "businessLine", "property", "company"];

function rule(overrides: Partial<AssignmentRuleView> & { id: string }): AssignmentRuleView {
  return {
    scope: {},
    referencePattern: null,
    categoryId: "cat-default",
    categoryLabel: "Default",
    isActive: true,
    createdAt: "2026-01-01T00:00:00Z",
    note: null,
    ...overrides,
  };
}

function query(overrides: Partial<AssignmentRuleQuery> = {}): AssignmentRuleQuery {
  return { scope: {}, reference: "", ...overrides };
}

describe("matchesQuery", () => {
  test("a rule with no pinned dimensions matches any scope", () => {
    const catchAll = rule({ id: "catch-all" });
    assert.equal(
      matchesQuery(
        catchAll,
        query({ scope: { supplier: "sup-1", company: "co-1" } }),
        ALL_DIMENSIONS,
      ),
      true,
    );
  });

  test("a rule pinned to a supplier matches only that supplier", () => {
    const telekom = rule({ id: "telekom", scope: { supplier: "sup-telekom" } });
    assert.equal(
      matchesQuery(telekom, query({ scope: { supplier: "sup-telekom" } }), ALL_DIMENSIONS),
      true,
    );
    assert.equal(
      matchesQuery(telekom, query({ scope: { supplier: "sup-vodafone" } }), ALL_DIMENSIONS),
      false,
    );
  });

  test("an inactive rule never matches, even with an otherwise perfect scope", () => {
    const disabled = rule({ id: "disabled", scope: { supplier: "sup-telekom" }, isActive: false });
    assert.equal(
      matchesQuery(disabled, query({ scope: { supplier: "sup-telekom" } }), ALL_DIMENSIONS),
      false,
    );
  });

  test("a reference pattern matches case-insensitively as a substring of the purpose text", () => {
    const rent = rule({ id: "rent", referencePattern: "Miete" });
    assert.equal(
      matchesQuery(rent, query({ reference: "MIETE Oktober 2026" }), ALL_DIMENSIONS),
      true,
    );
    assert.equal(matchesQuery(rent, query({ reference: "Nebenkosten" }), ALL_DIMENSIONS), false);
    assert.equal(matchesQuery(rent, query({ reference: "" }), ALL_DIMENSIONS), false);
  });

  test("scope and reference pattern both have to hold when a rule sets both", () => {
    const telekomRent = rule({
      id: "telekom-rent",
      scope: { supplier: "sup-telekom" },
      referencePattern: "Grundgebuehr",
    });
    assert.equal(
      matchesQuery(
        telekomRent,
        query({ scope: { supplier: "sup-telekom" }, reference: "Grundgebuehr Januar" }),
        ALL_DIMENSIONS,
      ),
      true,
    );
    assert.equal(
      matchesQuery(
        telekomRent,
        query({ scope: { supplier: "sup-telekom" }, reference: "Verbindungsentgelt" }),
        ALL_DIMENSIONS,
      ),
      false,
    );
    assert.equal(
      matchesQuery(
        telekomRent,
        query({ scope: { supplier: "sup-vodafone" }, reference: "Grundgebuehr Januar" }),
        ALL_DIMENSIONS,
      ),
      false,
    );
  });
});

describe("pickWinner", () => {
  test("the more specific of two matching rules wins", () => {
    const supplierOnly = rule({ id: "supplier-only", scope: { supplier: "sup-telekom" } });
    const supplierAndCompany = rule({
      id: "supplier-and-company",
      scope: { supplier: "sup-telekom", company: "co-iv0" },
    });
    const winner = pickWinner([supplierOnly, supplierAndCompany], ALL_DIMENSIONS);
    assert.equal(winner?.id, "supplier-and-company");
  });

  test("a rule with a reference pattern outranks a scope-only rule of otherwise equal weight", () => {
    const companyOnly = rule({ id: "company-only", scope: { company: "co-iv0" } });
    const companyWithReference = rule({
      id: "company-with-reference",
      scope: { company: "co-iv0" },
      referencePattern: "Miete",
    });
    const winner = pickWinner([companyOnly, companyWithReference], ALL_DIMENSIONS);
    assert.equal(winner?.id, "company-with-reference");
  });

  test("equally specific rules are won by the one created most recently", () => {
    const older = rule({
      id: "older",
      scope: { supplier: "sup-telekom" },
      createdAt: "2026-01-01T00:00:00Z",
    });
    const newer = rule({
      id: "newer",
      scope: { supplier: "sup-telekom" },
      createdAt: "2026-06-01T00:00:00Z",
    });
    assert.equal(pickWinner([older, newer], ALL_DIMENSIONS)?.id, "newer");
    assert.equal(pickWinner([newer, older], ALL_DIMENSIONS)?.id, "newer");
  });

  test("a catch-all rule only wins when nothing more specific also matches", () => {
    const catchAll = rule({ id: "catch-all" });
    const supplierOnly = rule({ id: "supplier-only", scope: { supplier: "sup-telekom" } });
    assert.equal(pickWinner([catchAll], ALL_DIMENSIONS)?.id, "catch-all");
    assert.equal(pickWinner([catchAll, supplierOnly], ALL_DIMENSIONS)?.id, "supplier-only");
  });

  test("an empty rule list has no winner", () => {
    assert.equal(pickWinner([], ALL_DIMENSIONS), null);
  });
});

describe("ruleSpecificity", () => {
  test("weighs supplier higher than business line, property or company", () => {
    const bySupplier = ruleSpecificity(rule({ id: "a", scope: { supplier: "s" } }), ALL_DIMENSIONS);
    const byCompany = ruleSpecificity(rule({ id: "b", scope: { company: "c" } }), ALL_DIMENSIONS);
    assert.ok(bySupplier > byCompany);
  });
});

describe("orderRules", () => {
  test("sorts the most specific, most recent rules first", () => {
    const broad = rule({ id: "broad", createdAt: "2026-01-01T00:00:00Z" });
    const narrow = rule({
      id: "narrow",
      scope: { supplier: "sup-telekom" },
      createdAt: "2026-01-02T00:00:00Z",
    });
    const ordered = orderRules([broad, narrow], ALL_DIMENSIONS);
    assert.deepEqual(
      ordered.map((r) => r.id),
      ["narrow", "broad"],
    );
  });
});

describe("findScopeTwin", () => {
  test("finds another rule with the identical scope and reference pattern", () => {
    const existing = rule({
      id: "existing",
      scope: { supplier: "sup-telekom" },
      referencePattern: "Miete",
    });
    const twin = findScopeTwin(
      [existing],
      { id: "new", scope: { supplier: "sup-telekom" }, referencePattern: "Miete" },
      ALL_DIMENSIONS,
    );
    assert.equal(twin?.id, "existing");
  });

  test("does not flag a rule with a different scope as a twin", () => {
    const existing = rule({ id: "existing", scope: { supplier: "sup-telekom" } });
    const twin = findScopeTwin(
      [existing],
      { id: "new", scope: { supplier: "sup-vodafone" }, referencePattern: null },
      ALL_DIMENSIONS,
    );
    assert.equal(twin, null);
  });

  test("never matches itself when editing an existing rule", () => {
    const existing = rule({ id: "existing", scope: { supplier: "sup-telekom" } });
    const twin = findScopeTwin(
      [existing],
      { id: "existing", scope: { supplier: "sup-telekom" }, referencePattern: null },
      ALL_DIMENSIONS,
    );
    assert.equal(twin, null);
  });
});

describe("winReason", () => {
  test("a rule with no pinned dimensions and no reference is a catch-all", () => {
    const catchAll = rule({ id: "catch-all" });
    assert.deepEqual(winReason(catchAll, ALL_DIMENSIONS), { kind: "catchAll" });
  });

  test("names the dimensions a scoped rule pins", () => {
    const telekom = rule({ id: "telekom", scope: { supplier: "sup-telekom", company: "co-iv0" } });
    assert.deepEqual(winReason(telekom, ALL_DIMENSIONS), {
      kind: "dimensions",
      dimensions: ["supplier", "company"],
      hasReference: false,
    });
  });

  test("a rule pinning nothing but matching on reference alone wins by reference", () => {
    const rentOnly = rule({ id: "rent-only", referencePattern: "Miete" });
    assert.deepEqual(winReason(rentOnly, ALL_DIMENSIONS), { kind: "reference" });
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

  test("a rule with the same scope but no reference pattern loses to one that has one", () => {
    const winner = rule({
      id: "winner",
      scope: { company: "co-iv0" },
      referencePattern: "Miete",
    });
    const loser = rule({ id: "loser", scope: { company: "co-iv0" } });
    assert.deepEqual(loseReason(winner, loser, ALL_DIMENSIONS), { kind: "reference" });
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
