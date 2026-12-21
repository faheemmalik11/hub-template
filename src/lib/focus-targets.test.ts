import assert from "node:assert/strict";
import { test } from "node:test";

import {
  focusSelector,
  focusSince,
  idsFromParam,
  isFocusMatch,
  linkFromPath,
} from "./focus-targets.ts";

const ID = "0a125036-56bf-445e-a08b-e9ea24e5a130";

test("selects every named target", () => {
  assert.equal(focusSelector("a,b"), '[data-focus="a"],[data-focus="b"]');
});

test("selects all rows for a filtered list", () => {
  assert.equal(focusSelector("rows"), "[data-focus-row]");
});

test("cannot break out of the selector", () => {
  assert.equal(focusSelector('a"]b'), '[data-focus="a]b"]');
});

test("marks only rows newer than the given time", () => {
  const focus = focusSince("2026-01-02T00:00:00Z");
  assert.equal(isFocusMatch(focus, "2026-01-03T00:00:00Z"), true);
  assert.equal(isFocusMatch(focus, "2026-01-01T00:00:00Z"), false);
  assert.equal(isFocusMatch(focus, undefined), false);
});

test("splits a stored path into page and search", () => {
  assert.deepEqual(linkFromPath("/a?tab=sales&focus=rows"), {
    to: "/a",
    search: { tab: "sales", focus: "rows" },
  });
  assert.deepEqual(linkFromPath("/a"), { to: "/a" });
});

test("keeps only real ids", () => {
  assert.deepEqual(idsFromParam(`${ID},nonsense`), [ID]);
  assert.equal(idsFromParam("nonsense"), undefined);
  assert.equal(idsFromParam(undefined), undefined);
});
