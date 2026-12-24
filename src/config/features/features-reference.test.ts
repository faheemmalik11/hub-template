import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const GENERATOR = "scripts/codebase/feature-reference.mjs";
const REFERENCE = "src/config/features/FEATURES.md";

describe("feature reference", () => {
  const generated = execFileSync("node", [GENERATOR, "--print"], { encoding: "utf8" });

  it("matches the catalogue, the permission keys and the routes it is built from", () => {
    assert.equal(readFileSync(REFERENCE, "utf8"), generated, `Run: node ${GENERATOR}`);
  });

  it("lists a real set of keys, so it cannot pass by reading nothing", () => {
    assert.ok(generated.match(/^\| `/gm)!.length > 80);
  });

  it("marks a switch that ships off", () => {
    assert.match(generated, /`page\.commission_deals`[^\n]*\*\*off\*\*/);
  });
});
