import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isAmbiguousThousands,
  parseDecimalText,
  parsePercentText,
  sanitizeDecimalEdit,
  sanitizeDecimalText,
  sanitizeDigitsEdit,
  dropsNumberSeparator,
  formatDecimalInput,
  setNumberLocale,
} from "./decimal-input.ts";

test("letters and symbols are removed while typing", () => {
  assert.equal(sanitizeDecimalText("12abc,5€ 0"), "12,50");
  assert.equal(sanitizeDecimalText("1a2"), "12");
  assert.equal(sanitizeDecimalText("e+10"), "10");
});

test("a minus sign is kept only at the start", () => {
  assert.equal(sanitizeDecimalText("-12-3"), "-123");
  assert.equal(sanitizeDecimalText("1-2"), "12");
});

test("empty input is null", () => {
  assert.equal(parseDecimalText(""), null);
  assert.equal(parseDecimalText("   "), null);
});

test("plain, comma and dot decimals parse", () => {
  assert.equal(parseDecimalText("250"), 250);
  assert.equal(parseDecimalText("250,00"), 250);
  assert.equal(parseDecimalText("250.5"), 250.5);
  assert.equal(parseDecimalText(" 32,61 "), 32.61);
  assert.equal(parseDecimalText("-12,5"), -12.5);
  assert.equal(parseDecimalText(",5"), 0.5);
});

test("thousands separators must sit in groups of three", () => {
  assert.equal(parseDecimalText("1.234,56"), 1234.56);
  assert.equal(parseDecimalText("1,234.56"), 1234.56);
  assert.equal(parseDecimalText("1.234.567"), 1234567);
  assert.equal(parseDecimalText("1,234,567"), 1234567);
  assert.ok(Number.isNaN(parseDecimalText("1.23.456")));
  assert.ok(Number.isNaN(parseDecimalText("12.34.5")));
  assert.ok(Number.isNaN(parseDecimalText("1,2,3")));
});

test("letters, symbols and stray signs are refused instead of dropped", () => {
  for (const bad of [
    "1a2",
    "12abc",
    "abc",
    "1e5",
    "€12",
    "12 50",
    "--5",
    "5-",
    "1-2",
    ".",
    ",",
    "-",
    "1,23,45.6",
  ]) {
    assert.ok(Number.isNaN(parseDecimalText(bad)), bad);
  }
});

test("two decimal separators of the same kind after a mixed number are refused", () => {
  assert.ok(Number.isNaN(parseDecimalText("1.234,56,7")));
  assert.ok(Number.isNaN(parseDecimalText("1,234.56.7")));
});

test("the cursor stays where the person was typing when a character is removed", () => {
  assert.deepEqual(sanitizeDecimalEdit("12a34,5", 3), { text: "1234,5", caret: 2 });
  assert.deepEqual(sanitizeDecimalEdit("1234,5", 6), { text: "1234,5", caret: 6 });
  assert.deepEqual(sanitizeDecimalEdit("abc", 3), { text: "", caret: 0 });
});

test("in money a single dot with three digits after it is German thousands", () => {
  assert.equal(parseDecimalText("1.000"), 1000);
  assert.equal(parseDecimalText("12.345"), 12345);
  assert.equal(parseDecimalText("999.999"), 999999);
  assert.equal(parseDecimalText("-1.000"), -1000);
  assert.equal(parseDecimalText("1.000,50"), 1000.5);
});

test("a dot stays a decimal point when it cannot be thousands", () => {
  assert.equal(parseDecimalText("1.5"), 1.5);
  assert.equal(parseDecimalText("12.50"), 12.5);
  assert.equal(parseDecimalText("0.500"), 0.5);
  assert.equal(parseDecimalText("1234.567"), 1234.567);
  assert.equal(parseDecimalText("1000.00"), 1000);
});

test("in a percentage the dot is always a decimal point", () => {
  assert.equal(parsePercentText("7.500"), 7.5);
  assert.equal(parsePercentText("19"), 19);
  assert.equal(parsePercentText("7,5"), 7.5);
});

test("text that only looks like a number is refused", () => {
  for (const text of [
    "1e5",
    "0x10",
    "Infinity",
    "NaN",
    "5abc",
    "abc12",
    "1-2",
    "--5",
    "1..2",
    "1,,2",
    ".",
    ",",
    "-",
    "٣",
  ]) {
    assert.ok(Number.isNaN(parseDecimalText(text, "de")), text);
    assert.ok(Number.isNaN(parsePercentText(text, "de")), text);
  }
});

test("empty and blank text means no value", () => {
  assert.equal(parseDecimalText("", "de"), null);
  assert.equal(parseDecimalText("   ", "de"), null);
});

test("in English the comma is the thousands mark and the dot is the decimal point", () => {
  assert.equal(parseDecimalText("1,000", "en"), 1000);
  assert.equal(parseDecimalText("1,234.56", "en"), 1234.56);
  assert.equal(parseDecimalText("1.000", "en"), 1);
  assert.equal(parseDecimalText("12.5", "en"), 12.5);
  assert.equal(parseDecimalText("1,234,567", "en"), 1234567);
  assert.equal(parsePercentText("7,500", "en"), 7.5);
});

test("mixed and badly grouped numbers are refused in both languages", () => {
  for (const locale of ["de", "en"] as const) {
    assert.ok(Number.isNaN(parseDecimalText("1.23.4", locale)), locale);
    assert.ok(Number.isNaN(parseDecimalText("1,23,4", locale)), locale);
    assert.ok(Number.isNaN(parseDecimalText("1.234,5,6", locale)), locale);
    assert.ok(Number.isNaN(parseDecimalText("12.34.567,8", locale)), locale);
  }
});

test("the ambiguity check follows the language", () => {
  assert.equal(isAmbiguousThousands("1.000", "de"), true);
  assert.equal(isAmbiguousThousands("1.000", "en"), false);
  assert.equal(isAmbiguousThousands("1,000", "en"), true);
  assert.equal(isAmbiguousThousands("1,000", "de"), false);
  assert.equal(isAmbiguousThousands("-12.345", "de"), true);
  assert.equal(isAmbiguousThousands("1.234,5", "de"), false);
  assert.equal(isAmbiguousThousands("0.500", "de"), false);
  assert.equal(isAmbiguousThousands("1234.567", "de"), false);
});

test("whole-number cleaning keeps the cursor", () => {
  assert.deepEqual(sanitizeDigitsEdit("12a3", 3), { text: "123", caret: 2 });
  assert.deepEqual(sanitizeDigitsEdit("1,5", 3), { text: "15", caret: 2 });
  assert.equal(dropsNumberSeparator("12.5"), true);
  assert.equal(dropsNumberSeparator("12,5"), true);
  assert.equal(dropsNumberSeparator("-5"), true);
  assert.equal(dropsNumberSeparator("12a3"), false);
  assert.equal(dropsNumberSeparator("1 234"), false);
  assert.equal(dropsNumberSeparator(""), false);
});

test("text written into a field is read back as the same number in both languages", () => {
  for (const locale of ["de", "en"] as const) {
    setNumberLocale(locale);
    for (const value of [0, 500, 1234.5, 1234567.89, 7.5, 0.125, "500.00", "19"]) {
      const text = formatDecimalInput(value);
      assert.equal(parseDecimalText(text), Number(value), `${locale} ${value} -> ${text}`);
    }
  }
  setNumberLocale("de");
  assert.equal(formatDecimalInput(1234.5), "1234,5");
  setNumberLocale("en");
  assert.equal(formatDecimalInput(1234.5), "1234.5");
  assert.equal(formatDecimalInput(null), "");
  assert.equal(formatDecimalInput(""), "");
  assert.equal(formatDecimalInput("abc"), "");
  setNumberLocale("de");
});
