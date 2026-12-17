import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { parseWhereClause, validateWhereClause, WhereClauseError } from "./where-parser.ts";
import type { QueryColumnSpec } from "./types.ts";

const columns: QueryColumnSpec[] = [
  { name: "issuer", type: "text", description: "supplier name" },
  { name: "cost_category", type: "text", description: "cost category" },
  { name: "amount_gross", type: "number", description: "gross amount" },
  { name: "document_date", type: "date", description: "invoice date" },
  { name: "paid_at", type: "date", description: "when it was paid" },
  { name: "has_confirmed_bank_match", type: "boolean", description: "reconciled" },
];

const rejects = (clause: string, because: RegExp) =>
  assert.throws(
    () => validateWhereClause(clause, columns),
    (error: Error) => {
      assert.ok(error instanceof WhereClauseError, `expected WhereClauseError, got ${error.name}`);
      assert.match(error.message, because);
      return true;
    },
  );

describe("validateWhereClause accepts what the model is meant to produce", () => {
  test("a supplier match", () => {
    assert.equal(validateWhereClause("issuer ilike '%KMAG%'", columns), "issuer ilike '%KMAG%'");
  });

  test("a number compared with a null check", () => {
    assert.equal(
      validateWhereClause("amount_gross > 100 and paid_at is null", columns),
      "amount_gross > 100 and paid_at is null",
    );
  });

  test("a date range", () => {
    assert.equal(
      validateWhereClause("document_date between '2025-01-01' and '2025-12-31'", columns),
      "document_date between '2025-01-01' and '2025-12-31'",
    );
  });

  test("a boolean", () => {
    assert.equal(
      validateWhereClause("has_confirmed_bank_match = true", columns),
      "has_confirmed_bank_match = true",
    );
  });

  test("two alternatives", () => {
    assert.equal(
      validateWhereClause("issuer ilike '%KMAG%' or issuer ilike '%EON%'", columns),
      "issuer ilike '%KMAG%' or issuer ilike '%EON%'",
    );
  });
});

// review_problem_count and review_unchecked were named in the prompt for a long time and exist in
// no table or view here -- they arrived with the port from another client. The clause reaches the
// database through invoices_filter_ids, so an unknown column is a failed search, not a narrower
// one. buildSqlPreviewConfig now takes its column list from nl_search_columns(); this is the net
// underneath that.
describe("validateWhereClause refuses a column the search does not have", () => {
  for (const ghost of ["review_problem_count", "review_unchecked", "belegart"]) {
    test(ghost, () => rejects(`${ghost} > 0`, /not allowed/i));
  }
});

describe("validateWhereClause refuses anything but a filter", () => {
  test("a second statement", () => rejects("issuer ilike '%a%'; drop table documents", /";"/));

  test("a trailing comment", () => rejects("amount_gross > 100 -- hidden", /"-"/));

  test("a subquery", () => rejects("issuer in (select name from suppliers)", /quoted string/i));

  test("a condition on no column at all", () => rejects("1=1", /column name/i));

  test("an empty clause", () => rejects("", /empty/i));

  test("more conditions than the cap", () =>
    rejects(
      Array.from({ length: 13 }, () => "amount_gross > 1").join(" and "),
      /more than 12 conditions/,
    ));
});

describe("parseWhereClause returns the filter the database builds from", () => {
  const filterOf = (clause: string) => parseWhereClause(clause, columns).filter;
  const gross = (value: number) => ({ column: "amount_gross", op: "=", value });

  test("and binds tighter than or", () => {
    assert.deepEqual(filterOf("amount_gross = 1 or amount_gross = 2 and amount_gross = 3"), {
      or: [gross(1), { and: [gross(2), gross(3)] }],
    });
  });

  test("brackets override that", () => {
    assert.deepEqual(filterOf("(amount_gross = 1 or amount_gross = 2) and amount_gross = 3"), {
      and: [{ or: [gross(1), gross(2)] }, gross(3)],
    });
  });

  test("not applies to the next condition only", () => {
    assert.deepEqual(filterOf("not amount_gross = 1 and paid_at is null"), {
      and: [{ not: gross(1) }, { column: "paid_at", op: "is_null" }],
    });
  });

  test("lists, ranges, patterns and date parts keep their values", () => {
    assert.deepEqual(filterOf("issuer not in ('a', 'O''Brien')"), {
      column: "issuer",
      op: "not_in",
      values: ["a", "O'Brien"],
    });
    assert.deepEqual(filterOf("document_date between '2025-01-01' and '2025-02-01'"), {
      column: "document_date",
      op: "between",
      values: ["2025-01-01", "2025-02-01"],
    });
    assert.deepEqual(filterOf("issuer like '%a%'"), {
      column: "issuer",
      op: "ilike",
      value: "%a%",
    });
    assert.deepEqual(filterOf("extract(month from document_date) = 3"), {
      column: "document_date",
      part: "month",
      op: "=",
      value: 3,
    });
  });
});
