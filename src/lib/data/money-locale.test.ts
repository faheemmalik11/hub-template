import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveMoneyLocale } from "./money-locale";

test("without a setting money follows the UI locale", () => {
  assert.equal(resolveMoneyLocale(undefined, "en-US"), "en-US");
  assert.equal(resolveMoneyLocale(undefined, "de-DE"), "de-DE");
});

test("a configured money locale wins over the UI locale", () => {
  assert.equal(resolveMoneyLocale("de-DE", "en-US"), "de-DE");
  assert.equal(resolveMoneyLocale("de-DE", "de-DE"), "de-DE");
});
