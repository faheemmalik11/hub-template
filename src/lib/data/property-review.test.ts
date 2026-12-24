import assert from "node:assert/strict";
import { test } from "node:test";
import { needsMasterDataReview, propertySelectColumns } from "./property-review";

const now = new Date("2026-12-24T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

test("a column that is not loaded needs no review", () => {
  assert.equal(needsMasterDataReview(undefined, now), false);
});

test("a property never reviewed needs review", () => {
  assert.equal(needsMasterDataReview(null, now), true);
});

test("a review from today or 179 days ago is still fresh", () => {
  assert.equal(needsMasterDataReview(daysAgo(0), now), false);
  assert.equal(needsMasterDataReview(daysAgo(179), now), false);
});

test("a review from 181 days ago is stale", () => {
  assert.equal(needsMasterDataReview(daysAgo(181), now), true);
});

test("no optional column leaves the select list unchanged", () => {
  assert.equal(propertySelectColumns("id, code", []), "id, code");
});

test("optional columns are appended", () => {
  assert.equal(
    propertySelectColumns("id, code", ["reviewed_at", "drive_folder_url"]),
    "id, code, reviewed_at, drive_folder_url",
  );
});
