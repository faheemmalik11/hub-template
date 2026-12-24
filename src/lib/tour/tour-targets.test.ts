import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const SOURCE_ROOT = join(process.cwd(), "src");

const TARGETS_BUILT_FROM_VARIABLES = new Set([
  "commission-buyer-payer-customer-2",
  "invoice-detail-tab-history",
  "invoice-detail-tab-payment",
]);

function sourceFiles(): string[] {
  return readdirSync(SOURCE_ROOT, { recursive: true, encoding: "utf8" })
    .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path))
    .map((path) => join(SOURCE_ROOT, path));
}

function isStepFile(path: string): boolean {
  return path.endsWith("/tours.ts") || path.endsWith("-task.ts");
}

function stepTargets(stepFiles: string[]): Map<string, string> {
  const targets = new Map<string, string>();
  for (const file of stepFiles) {
    for (const match of readFileSync(file, "utf8").matchAll(/\btarget:\s*"([^"]+)"/g)) {
      for (const name of match[1].split("|")) targets.set(name, file.replace(SOURCE_ROOT, "src"));
    }
  }
  return targets;
}

function quotedNamesOutsideSteps(otherFiles: string[]): Set<string> {
  const names = new Set<string>();
  for (const file of otherFiles) {
    for (const match of readFileSync(file, "utf8").matchAll(/["'`]([A-Za-z0-9_\-${}.]+)["'`]/g)) {
      names.add(match[1]);
    }
  }
  return names;
}

function escapeForRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function templatePatterns(names: Set<string>): RegExp[] {
  return [...names]
    .filter((name) => name.includes("${") && name.split("${")[0].length >= 4)
    .map((name) => new RegExp(`^${escapeForRegExp(name).replace(/\\\$\\\{[^}]*\\\}/g, ".+")}$`));
}

describe("guided tour and practice targets", () => {
  it("point at a marker that a screen actually renders", () => {
    const files = sourceFiles();
    const targets = stepTargets(files.filter(isStepFile));
    const names = quotedNamesOutsideSteps(files.filter((file) => !isStepFile(file)));
    const patterns = templatePatterns(names);

    const missing = [...targets]
      .filter(([name]) => !TARGETS_BUILT_FROM_VARIABLES.has(name))
      .filter(([name]) => !names.has(name) && !patterns.some((pattern) => pattern.test(name)))
      .map(([name, file]) => `${name} (used in ${file})`);

    assert.deepEqual(missing, []);
  });

  it("finds a real set of targets, so the check cannot pass by reading nothing", () => {
    const targets = stepTargets(sourceFiles().filter(isStepFile));
    assert.ok(targets.size > 100);
  });
});
