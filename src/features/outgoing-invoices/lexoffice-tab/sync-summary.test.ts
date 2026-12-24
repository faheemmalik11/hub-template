import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  companiesReadyToSync,
  hasSavedKey,
  latestRunByCompany,
  summarizeSyncResults,
} from "./sync-summary.ts";

const run = (company_id: string, created_at: string) => ({
  id: `${company_id}${created_at}`,
  company_id,
  status: "success" as const,
  invoices_synced: 1,
  customers_synced: 1,
  error_message: null,
  triggered_by: null,
  created_at,
});

const setting = (company_id: string, is_enabled: boolean, key_saved_at: string | null) => ({
  company_id,
  is_enabled,
  note: null,
  key_saved_at,
  updated_by: null,
  updated_at: "2026-01-01T00:00:00Z",
});

describe("latestRunByCompany", () => {
  test("keeps the newest row per company whatever the order", () => {
    const latest = latestRunByCompany([
      run("a", "2026-01-01T00:00:00Z"),
      run("a", "2026-01-03T00:00:00Z"),
      run("b", "2026-01-02T00:00:00Z"),
      run("a", "2026-01-02T00:00:00Z"),
    ]);
    assert.equal(latest.get("a")?.created_at, "2026-01-03T00:00:00Z");
    assert.equal(latest.size, 2);
  });
});

describe("companiesReadyToSync", () => {
  test("needs the switch on and a saved key", () => {
    const ready = companiesReadyToSync([
      setting("a", true, "2026-01-01T00:00:00Z"),
      setting("b", false, "2026-01-01T00:00:00Z"),
      setting("c", true, null),
    ]);
    assert.deepEqual(ready, ["a"]);
    assert.equal(hasSavedKey(undefined), false);
  });
});

describe("summarizeSyncResults", () => {
  test("adds up successes and reports the first failure", () => {
    const summary = summarizeSyncResults([
      { companyId: "a", status: "success", invoicesSynced: 3, customersSynced: 2 },
      {
        companyId: "b",
        status: "error",
        invoicesSynced: 0,
        customersSynced: 0,
        error: "Key rejected",
      },
      { companyId: "c", status: "success", invoicesSynced: 1, customersSynced: 0 },
    ]);
    assert.deepEqual(summary, {
      invoices: 4,
      customers: 2,
      failedCount: 1,
      firstError: "Key rejected",
      isEmpty: false,
    });
  });

  test("an empty answer is flagged", () => {
    assert.equal(summarizeSyncResults([]).isEmpty, true);
  });
});
