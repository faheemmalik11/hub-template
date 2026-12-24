import assert from "node:assert/strict";
import { test } from "node:test";
import { dateInputProblem, isRealIsoDate, parseDateText } from "./date-input.ts";

test("only dates that exist are real", () => {
  assert.equal(isRealIsoDate("2026-02-28"), true);
  assert.equal(isRealIsoDate("2024-02-29"), true);
  assert.equal(isRealIsoDate("2026-02-29"), false);
  assert.equal(isRealIsoDate("2026-02-31"), false);
  assert.equal(isRealIsoDate("2026-13-01"), false);
  assert.equal(isRealIsoDate("2026-00-10"), false);
  assert.equal(isRealIsoDate("2026-1-1"), false);
  assert.equal(isRealIsoDate("abc"), false);
  assert.equal(isRealIsoDate(""), false);
});

test("a date is checked against the supported years and the field bounds", () => {
  assert.equal(dateInputProblem(""), null);
  assert.equal(dateInputProblem("2026-12-01"), null);
  assert.equal(dateInputProblem("2026-02-30"), "notADate");
  assert.equal(dateInputProblem("1989-12-31"), "outsideSupportedYears");
  assert.equal(dateInputProblem("2100-01-01"), "outsideSupportedYears");
  assert.equal(dateInputProblem("1990-01-01"), null);
  assert.equal(dateInputProblem("2099-12-31"), null);
  assert.equal(dateInputProblem("2026-05-01", { min: "2026-06-01" }), "beforeMin");
  assert.equal(dateInputProblem("2026-07-01", { max: "2026-06-01" }), "afterMax");
  assert.equal(dateInputProblem("2026-06-01", { min: "2026-06-01", max: "2026-06-01" }), null);
});

test("typed text is read by the language it is typed in", () => {
  assert.equal(parseDateText("15.8.2026", "de"), "2026-08-15");
  assert.equal(parseDateText("15.08.26", "de"), "2026-08-15");
  assert.equal(parseDateText("2026-08-15", "de"), "2026-08-15");
  assert.equal(parseDateText("5/6/2026", "de"), "2026-06-05");
  assert.equal(parseDateText("5/6/2026", "en"), "2026-05-06");
  assert.equal(parseDateText("8/15/2026", "en"), "2026-08-15");
  assert.equal(parseDateText("15/8/2026", "en"), null);
  assert.equal(parseDateText("15082026", "de"), "2026-08-15");
  assert.equal(parseDateText("08152026", "en"), "2026-08-15");
});

test("text that is not a real date is refused, not guessed", () => {
  for (const text of [
    "31.02.2026",
    "29.2.2026",
    "0.1.2026",
    "1.13.2026",
    "abc",
    "1.1.",
    "",
    "1.1.999",
    "1.1.0999",
    "15.8.20266",
    "1.1.2026x",
  ]) {
    assert.equal(parseDateText(text, "de"), null, text);
  }
});
