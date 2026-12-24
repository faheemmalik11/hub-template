import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { shouldShowCategoryTypeColumn } from "./category-columns.ts";

describe("shouldShowCategoryTypeColumn", () => {
  test("hides the column when there are no categories", () => {
    assert.equal(shouldShowCategoryTypeColumn([]), false);
  });

  test("hides the column when every category has the same direction", () => {
    assert.equal(
      shouldShowCategoryTypeColumn([{ direction: "incoming" }, { direction: "incoming" }]),
      false,
    );
  });

  test("shows the column when categories have both directions", () => {
    assert.equal(
      shouldShowCategoryTypeColumn([{ direction: "incoming" }, { direction: "outgoing" }]),
      true,
    );
  });
});
