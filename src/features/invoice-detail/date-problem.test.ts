import assert from "node:assert/strict";
import { test } from "node:test";
import { dateProblems } from "./date-problem.ts";

const original = {
  document_date: "2026-12-01",
  due_date: "",
  service_period_from: "",
  service_period_to: "",
};

test("a due date before the invoice date is refused", () => {
  assert.deepEqual(dateProblems({ ...original, due_date: "2020-01-01" }, original), {
    due_date: "dueBeforeInvoice",
  });
});

test("the same day or later is fine", () => {
  assert.deepEqual(dateProblems({ ...original, due_date: "2026-12-01" }, original), {});
  assert.deepEqual(dateProblems({ ...original, due_date: "2027-01-15" }, original), {});
});

test("an empty date is never a problem", () => {
  assert.deepEqual(dateProblems({ ...original, due_date: "" }, original), {});
  assert.deepEqual(dateProblems({ ...original, document_date: "" }, original), {});
});

test("moving the invoice date past an existing due date is caught", () => {
  const stored = { ...original, due_date: "2026-12-10" };
  assert.deepEqual(dateProblems({ ...stored, document_date: "2026-12-20" }, stored), {
    due_date: "dueBeforeInvoice",
  });
});

test("old data that was already odd does not block an unrelated edit", () => {
  const stored = { ...original, due_date: "2020-01-01" };
  assert.deepEqual(dateProblems({ ...stored }, stored), {});
});

test("a service period must not end before it starts", () => {
  const found = dateProblems(
    { ...original, service_period_from: "2026-06-30", service_period_to: "2026-06-01" },
    original,
  );
  assert.deepEqual(found, { service_period_to: "periodReversed" });
  assert.deepEqual(
    dateProblems(
      { ...original, service_period_from: "2026-06-01", service_period_to: "2026-06-30" },
      original,
    ),
    {},
  );
});
