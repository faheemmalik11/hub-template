import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const OPEN_WITHOUT_SIGN_IN = ["run_now_enabled"];
const SCHEMA_FOLDER = new URL("../../supabase/schema/", import.meta.url);

const sql = readdirSync(SCHEMA_FOLDER)
  .filter((name) => name.endsWith(".sql"))
  .sort()
  .map((name) => readFileSync(new URL(name, SCHEMA_FOLDER), "utf8"))
  .join("\n")
  .replace(/--[^\n]*/g, "");

function privilegedFunctions(): string[] {
  const names = new Set<string>();
  const header = /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?(\w+)\s*\(/gi;
  for (const match of sql.matchAll(header)) {
    const rest = sql.slice(match.index + match[0].length);
    const opening = /\bas\s+(\$\w*\$)/i.exec(rest);
    if (!opening) continue;
    const head = rest.slice(0, opening.index);
    const bodyEnd = rest.indexOf(opening[1], opening.index + opening[0].length);
    const tail = rest.slice(bodyEnd).split(";")[0];
    if (/security\s+definer/i.test(head + tail) && !/returns\s+trigger/i.test(head)) {
      names.add(match[1]);
    }
  }
  return [...names];
}

function isClosedToAnonymous(name: string): boolean {
  const revoke = new RegExp(
    `revoke\\s+(?:execute|all)\\s+on\\s+function\\s+(?:public\\.)?${name}\\s*\\([^;]*\\bfrom\\b[^;]*\\banon\\b`,
    "i",
  );
  return revoke.test(sql);
}

test("every privileged database function is closed to callers who are not signed in", () => {
  const open = privilegedFunctions().filter(
    (name) => !OPEN_WITHOUT_SIGN_IN.includes(name) && !isClosedToAnonymous(name),
  );
  assert.deepEqual(open, []);
});
