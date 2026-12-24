import assert from "node:assert/strict";
import { test } from "node:test";
import { isoDateSchema } from "./date-schemas.ts";

test("a date from a caller must exist and sit in the supported years", () => {
  assert.equal(isoDateSchema.safeParse("2026-07-30").success, true);
  assert.equal(isoDateSchema.safeParse("2024-02-29").success, true);
  for (const bad of [
    "",
    "2026-02-30",
    "2026-7-30",
    "30.07.2026",
    "abc",
    "0999-01-01",
    "2100-01-01",
    "2026-13-01",
  ]) {
    assert.equal(isoDateSchema.safeParse(bad).success, false, bad);
  }
  assert.equal(isoDateSchema.nullable().safeParse(null).success, true);
});
