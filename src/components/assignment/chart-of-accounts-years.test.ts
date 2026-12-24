import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { chartFiscalYearOptions, chartFiscalYears } from "./chart-of-accounts-years.ts";

describe("chartFiscalYears", () => {
  it("lists next year first and 2020 last", () => {
    const years = chartFiscalYears(2026);
    assert.equal(years[0], 2027);
    assert.equal(years[years.length - 1], 2020);
  });

  it("gives string values for the selector", () => {
    assert.deepEqual(chartFiscalYearOptions(2026)[1], { value: "2026", label: "2026" });
  });
});
