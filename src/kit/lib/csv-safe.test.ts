import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { asPlainText } from "./csv-safe.ts";

describe("asPlainText", () => {
  it("turns a formula into text", () => {
    for (const cell of [
      '=HYPERLINK("https://example.invalid","x")',
      "+cmd|' /C calc'!A0",
      "-2+3+cmd|' /C calc'!A0",
      "@SUM(A1:A2)",
      "\t=1+1",
    ]) {
      assert.equal(asPlainText(cell), `'${cell}`, cell);
    }
  });

  it("leaves numbers and ordinary text alone", () => {
    for (const cell of ["-12,50", "-1.234,56 €", "+49 170 1234567", "-5 %", "Müller GmbH", ""]) {
      assert.equal(asPlainText(cell), cell, cell);
    }
  });
});
