import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ALL_COMPANIES,
  NO_COMPANY,
  nextChosenCompanies,
  tickedCompanies,
} from "./company-picker.ts";

function click(chosen: string[], value: string, companyIds: string[]) {
  const ticked = tickedCompanies(chosen, companyIds);
  const next = ticked.includes(value) ? ticked.filter((v) => v !== value) : [...ticked, value];
  return nextChosenCompanies(chosen, next, companyIds);
}

const two = ["a", "b"];

test("all companies ticks every box", () => {
  assert.deepEqual(tickedCompanies([], two), [ALL_COMPANIES, "a", "b"]);
});

test("clicking a ticked All companies unticks everything", () => {
  assert.deepEqual(click([], ALL_COMPANIES, two), [NO_COMPANY]);
  assert.deepEqual(tickedCompanies([NO_COMPANY], two), []);
});

test("unticking one company keeps the others", () => {
  assert.deepEqual(click([], "a", two), ["b"]);
});

test("unticking the only company leaves nothing ticked", () => {
  assert.deepEqual(click([], "a", ["a"]), [NO_COMPANY]);
});

test("from nothing, a company or All companies can be ticked", () => {
  assert.deepEqual(click([NO_COMPANY], "a", two), ["a"]);
  assert.deepEqual(click([NO_COMPANY], ALL_COMPANIES, two), []);
});

test("unticking the last chosen company leaves nothing ticked, not everything", () => {
  assert.deepEqual(click(["a"], "a", two), [NO_COMPANY]);
});

test("ticking All companies over a choice gives all", () => {
  assert.deepEqual(click(["a"], ALL_COMPANIES, two), []);
});

test("ticking every company by hand stays a fixed list", () => {
  assert.deepEqual(click(["a"], "b", two), ["a", "b"]);
});

test("a company missing from the list is kept while another one is ticked", () => {
  assert.deepEqual(click(["hidden"], "a", two), ["hidden", "a"]);
});

test("a company missing from the list does not count as a choice on its own", () => {
  assert.deepEqual(click(["hidden", "a"], "a", two), [NO_COMPANY]);
});

test("before the companies load, All companies can still be unticked", () => {
  assert.deepEqual(click([], ALL_COMPANIES, []), [NO_COMPANY]);
});
