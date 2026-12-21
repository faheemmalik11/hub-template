import assert from "node:assert/strict";
import { test } from "node:test";
import {
  sharePointAddressInput,
  sharePointSearchInput,
  sharePointSiteIdInput,
} from "./sharepoint-input.ts";

test("a site id is one safe path segment", () => {
  const ok =
    "contoso.sharepoint.com,0a1b2c3d-1111-2222-3333-444455556666,9f8e7d6c-aaaa-bbbb-cccc-ddddeeeeffff";
  assert.equal(sharePointSiteIdInput.safeParse(ok).success, true);
  for (const bad of [
    "",
    "   ",
    "a/b",
    "x/../../me",
    "a?b",
    "a#b",
    "a b",
    "a%2f",
    "x".repeat(301),
  ]) {
    assert.equal(sharePointSiteIdInput.safeParse(bad).success, false, bad);
  }
});

test("address and search text are trimmed, non-empty and bounded", () => {
  assert.equal(
    sharePointAddressInput.parse("  https://a.sharepoint.com/sites/x  "),
    "https://a.sharepoint.com/sites/x",
  );
  assert.equal(sharePointAddressInput.safeParse("   ").success, false);
  assert.equal(sharePointAddressInput.safeParse("x".repeat(501)).success, false);
  assert.equal(sharePointSearchInput.safeParse("x".repeat(200)).success, true);
  assert.equal(sharePointSearchInput.safeParse("x".repeat(201)).success, false);
  assert.equal(sharePointSearchInput.safeParse("").success, false);
});
