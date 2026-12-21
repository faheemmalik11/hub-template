import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { groupPermissions, groupState, PERMISSION_GROUPS } from "./permission-groups.ts";

const catalogue = readFileSync(new URL("../../supabase/catalogue.sql", import.meta.url), "utf8");
const catalogueKeys = [
  ...catalogue.matchAll(/\(\s*'([a-z_]+\.[a-z_.]+)',\s*'(?:page|section|action)'/g),
].map((match) => match[1]);
const groupedKeys: string[] = PERMISSION_GROUPS.flatMap((group) => [...group.keys]);

test("every catalogue permission belongs to a row on the roles screen", () => {
  assert.ok(catalogueKeys.length > 50);
  assert.deepEqual(
    catalogueKeys.filter((key) => !groupedKeys.includes(key)),
    [],
  );
});

test("no permission sits in two rows", () => {
  assert.equal(new Set(groupedKeys).size, groupedKeys.length);
});

test("rows hold only live permissions, and unknown ones stay reachable", () => {
  const rows = groupPermissions(["documents.write", "module.invoices", "client.extra"]);
  assert.deepEqual(rows, [
    { id: "invoicesEdit", keys: ["documents.write"] },
    { id: "client.extra", keys: ["client.extra"] },
  ]);
});

test("a row is all, some or none", () => {
  assert.equal(groupState(["a", "b"], new Set(["a", "b"])), "all");
  assert.equal(groupState(["a", "b"], new Set(["a"])), "some");
  assert.equal(groupState(["a", "b"], new Set()), "none");
});
