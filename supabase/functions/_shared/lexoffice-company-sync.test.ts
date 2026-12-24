import { assert, assertEquals } from "jsr:@std/assert@1";
import { fakeDb } from "./fake-db.ts";
import type { SyncReader } from "./lexoffice-company-sync.ts";
import { runCompanySync, syncCompanyInvoices } from "./lexoffice-company-sync.ts";
import { syncStoreFor } from "./lexoffice-company-sync-store.ts";
import { handleCompanySync } from "./lexoffice-company-sync-handler.ts";
import {
  COMPANY_ID,
  cronRequest,
  dbWithCaller,
  OTHER_COMPANY_ID,
  sealedCompanyKey,
  SECRET_KEY,
  TENANT_KEY,
  userRequest,
  withEnv,
} from "./test-support.ts";
import { companyKeyChannel } from "./lexoffice-client.ts";

const FAR = Date.now() + 60_000;

function entry(id: string, status: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    voucherNumber: `RE-${id}`,
    voucherStatus: status,
    voucherDate: "2026-03-05T00:00:00.000+01:00",
    dueDate: "2026-03-19T00:00:00.000+01:00",
    contactId: "contact-1",
    contactName: "Acme",
    totalAmount: 119,
    taxAmount: 19,
    ...extra,
  };
}

function readerOf(
  pages: Record<string, ReturnType<typeof entry>[] | Error>,
): SyncReader {
  return {
    listInvoices: (status) => {
      const result = pages[status] ?? [];
      if (result instanceof Error) return Promise.reject(result);
      return Promise.resolve({ entries: result, isLastPage: true });
    },
    contact: (id) =>
      Promise.resolve({
        id,
        isCompany: true,
        name: "Acme GmbH",
        street: "Main St 1",
        zip: "10115",
        city: "Berlin",
        countryCode: "DE",
        email: null,
      }),
    latestDunning: () => Promise.resolve({ level: 2, dueDate: "2026-04-01" }),
    invoiceNetAmount: () => Promise.resolve(100),
  };
}

function baseTables() {
  return {
    customers: [] as Record<string, unknown>[],
    outgoing_invoices: [] as Record<string, unknown>[],
    lexoffice_sync_log: [] as Record<string, unknown>[],
  };
}

Deno.test("invoices and their customer are mirrored, matched by the LexOffice ids", async () => {
  const db = fakeDb({ tables: baseTables() });
  const reader = readerOf({ open: [entry("v1", "open")], paid: [entry("v2", "paid")] });
  const outcome = await syncCompanyInvoices(COMPANY_ID, reader, syncStoreFor(db, COMPANY_ID), FAR);
  assertEquals(outcome.failures, []);
  assertEquals(outcome.invoicesSynced, 2);
  assertEquals(outcome.customersSynced, 1);
  assertEquals(db.tables.customers.length, 1);
  assertEquals(db.tables.customers[0].accounting_external_id, "contact-1");
  const [first, second] = db.tables.outgoing_invoices;
  assertEquals(first.accounting_external_id, "v1");
  assertEquals(first.status, "sent");
  assertEquals(first.amount_net, 100);
  assertEquals(first.amount_gross, 119);
  assertEquals(first.invoice_date, "2026-03-05");
  assertEquals(first.reminder_level, 2);
  assertEquals(second.status, "paid");
  assertEquals(first.company_id, COMPANY_ID);
});

Deno.test("running twice updates the same rows and does not duplicate", async () => {
  const db = fakeDb({ tables: baseTables() });
  const reader = readerOf({ open: [entry("v1", "open")] });
  await syncCompanyInvoices(COMPANY_ID, reader, syncStoreFor(db, COMPANY_ID), FAR);
  const again = await syncCompanyInvoices(
    COMPANY_ID,
    readerOf({ paid: [entry("v1", "paid")] }),
    syncStoreFor(db, COMPANY_ID),
    FAR,
  );
  assertEquals(again.customersSynced, 0);
  assertEquals(db.tables.outgoing_invoices.length, 1);
  assertEquals(db.tables.outgoing_invoices[0].status, "paid");
  assertEquals(db.tables.customers.length, 1);
});

Deno.test("a voucher owned by another company is never taken over", async () => {
  const tables = baseTables();
  tables.outgoing_invoices.push({
    id: "row1",
    accounting_external_id: "v1",
    company_id: OTHER_COMPANY_ID,
    status: "draft",
    deleted_at: null,
  });
  const db = fakeDb({ tables });
  const outcome = await syncCompanyInvoices(
    COMPANY_ID,
    readerOf({ open: [entry("v1", "open")] }),
    syncStoreFor(db, COMPANY_ID),
    FAR,
  );
  assertEquals(outcome.invoicesSynced, 0);
  assertEquals(db.tables.outgoing_invoices[0].company_id, OTHER_COMPANY_ID);
  assertEquals(db.tables.outgoing_invoices[0].status, "draft");
});

Deno.test("a trashed invoice is not brought back and a manual status is kept", async () => {
  const tables = baseTables();
  tables.outgoing_invoices.push(
    { id: "t", accounting_external_id: "v1", company_id: COMPANY_ID, deleted_at: "2026-01-01" },
    {
      id: "m",
      accounting_external_id: "v2",
      company_id: COMPANY_ID,
      status: "cancelled",
      status_source: "manual",
      deleted_at: null,
    },
  );
  const db = fakeDb({ tables });
  await syncCompanyInvoices(
    COMPANY_ID,
    readerOf({ open: [entry("v1", "open"), entry("v2", "open")] }),
    syncStoreFor(db, COMPANY_ID),
    FAR,
  );
  assertEquals(db.tables.outgoing_invoices.length, 2);
  assertEquals(db.tables.outgoing_invoices[1].status, "cancelled");
  assertEquals(db.tables.outgoing_invoices[1].invoice_number, "RE-v2");
});

Deno.test("a customer already held by another company is not reused", async () => {
  const tables = baseTables();
  tables.customers.push({
    id: "c1",
    accounting_external_id: "contact-1",
    company_id: OTHER_COMPANY_ID,
    deleted_at: null,
  });
  const db = fakeDb({ tables });
  const outcome = await syncCompanyInvoices(
    COMPANY_ID,
    readerOf({ open: [entry("v1", "open")] }),
    syncStoreFor(db, COMPANY_ID),
    FAR,
  );
  assertEquals(outcome.invoicesSynced, 0);
  assertEquals(db.tables.outgoing_invoices.length, 0);
});

Deno.test("a status bucket that fails is reported and never logged as success", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const db = fakeDb({
      tables: {
        ...baseTables(),
        lexoffice_company_settings: [{ company_id: COMPANY_ID, is_enabled: true }],
        credentials: [{
          channel_key: companyKeyChannel(COMPANY_ID),
          name: "LEXOFFICE_API_KEY",
          value: await sealedCompanyKey(COMPANY_ID),
        }],
      },
    });
    const result = await runCompanySync(
      db,
      COMPANY_ID,
      "user",
      FAR,
      () =>
        readerOf({
          open: [entry("v1", "open")],
          overdue: new Error("Lexoffice answered 500: boom"),
        }),
    );
    assertEquals(result.status, "error");
    assertEquals(result.invoicesSynced, 1);
    assert(result.error?.includes("overdue"));
    assert(!result.error?.includes("boom"));
    assertEquals(db.tables.lexoffice_sync_log.length, 1);
    assertEquals(db.tables.lexoffice_sync_log[0].status, "error");
    assertEquals(db.tables.lexoffice_sync_log[0].invoices_synced, 1);
    assertEquals(db.tables.lexoffice_sync_log[0].triggered_by, "user");
  }));

Deno.test("an invoice that cannot be saved makes the run an error", async () => {
  const db = fakeDb({
    tables: baseTables(),
    failOn: (table, operation) =>
      table === "outgoing_invoices" && operation === "insert"
        ? { message: "disk full" }
        : undefined,
  });
  const outcome = await syncCompanyInvoices(
    COMPANY_ID,
    readerOf({ open: [entry("v1", "open")] }),
    syncStoreFor(db, COMPANY_ID),
    FAR,
  );
  assertEquals(outcome.invoicesSynced, 0);
  assertEquals(outcome.failures.length, 1);
});

Deno.test("the time limit is a failure, not a success", async () => {
  const db = fakeDb({ tables: baseTables() });
  const outcome = await syncCompanyInvoices(
    COMPANY_ID,
    readerOf({ open: [entry("v1", "open")] }),
    syncStoreFor(db, COMPANY_ID),
    Date.now() - 1,
  );
  assert(outcome.failures.length > 0);
});

async function companyWithKey(companyId: string) {
  return {
    settings: { company_id: companyId, is_enabled: true },
    credential: {
      channel_key: companyKeyChannel(companyId),
      name: "LEXOFFICE_API_KEY",
      value: await sealedCompanyKey(companyId),
    },
  };
}

Deno.test("cron run: one company failing does not stop the others, one log row each", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const a = await companyWithKey(COMPANY_ID);
    const b = await companyWithKey(OTHER_COMPANY_ID);
    const db = dbWithCaller([], {
      ...baseTables(),
      lexoffice_company_settings: [a.settings, b.settings],
      credentials: [a.credential, b.credential],
    });
    let calls = 0;
    const response = await handleCompanySync(cronRequest({}, "vault-secret"), {
      db,
      accessCheckFor: () => () => Promise.resolve(false),
      readerFor: () => {
        calls++;
        return calls === 1
          ? readerOf({ open: new Error("Lexoffice refused the API key") })
          : readerOf({ open: [entry("v1", "open")] });
      },
    });
    assertEquals(response.status, 200);
    const { results } = await response.json();
    assertEquals(results.length, 2);
    assertEquals(results[0].status, "error");
    assertEquals(results[1].status, "success");
    assertEquals(db.tables.lexoffice_sync_log.length, 2);
    assertEquals(db.tables.lexoffice_sync_log.map((row) => row.triggered_by), ["cron", "cron"]);
    assert(!JSON.stringify(results).includes(SECRET_KEY));
  }));

Deno.test("cron run skips enabled companies that have no stored key", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const a = await companyWithKey(COMPANY_ID);
    const db = dbWithCaller([], {
      ...baseTables(),
      lexoffice_company_settings: [a.settings, { company_id: OTHER_COMPANY_ID, is_enabled: true }],
      credentials: [a.credential],
    });
    const response = await handleCompanySync(cronRequest({}, "vault-secret"), {
      db,
      accessCheckFor: () => () => Promise.resolve(false),
      readerFor: () => readerOf({}),
    });
    const { results } = await response.json();
    assertEquals(results.map((r: { companyId: string }) => r.companyId), [COMPANY_ID]);
  }));

Deno.test("a wrong or missing sync secret is not the cron path", async () => {
  const db = dbWithCaller([]);
  const deps = { db, accessCheckFor: () => () => Promise.resolve(true) };
  assertEquals((await handleCompanySync(cronRequest({}, "wrong"), deps)).status, 403);
  assertEquals((await handleCompanySync(cronRequest({}, null), deps)).status, 403);
});

Deno.test("a signed-in user needs the sync permission", async () => {
  const db = dbWithCaller([]);
  const response = await handleCompanySync(userRequest({ companyId: COMPANY_ID }), {
    db,
    accessCheckFor: () => () => Promise.resolve(true),
  });
  assertEquals(response.status, 403);
});

Deno.test("a user cannot sync a company they have no access to", async () => {
  const db = dbWithCaller(["lexoffice.sync"], baseTables());
  const response = await handleCompanySync(userRequest({ companyId: COMPANY_ID }), {
    db,
    accessCheckFor: () => () => Promise.resolve(false),
  });
  assertEquals(response.status, 403);
  assertEquals(db.tables.lexoffice_sync_log.length, 0);
});

Deno.test("a company without a switched-on key logs a plain error", async () => {
  const db = dbWithCaller(["lexoffice.sync"], baseTables());
  const response = await handleCompanySync(userRequest({ companyId: COMPANY_ID }), {
    db,
    accessCheckFor: () => () => Promise.resolve(true),
  });
  const { results } = await response.json();
  assertEquals(results[0].status, "error");
  assert(results[0].error.includes("no LexOffice key"));
  assertEquals(db.tables.lexoffice_sync_log.length, 1);
});

Deno.test("a bad company id is refused and only GET-less POST is allowed", async () => {
  const db = dbWithCaller(["lexoffice.sync"]);
  const deps = { db, accessCheckFor: () => () => Promise.resolve(true) };
  assertEquals((await handleCompanySync(userRequest({ companyId: "nope" }), deps)).status, 400);
  const get = new Request("http://localhost/fn", { method: "GET" });
  assertEquals((await handleCompanySync(get, deps)).status, 405);
});

Deno.test("a user run without a company id only covers companies they may access", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const a = await companyWithKey(COMPANY_ID);
    const b = await companyWithKey(OTHER_COMPANY_ID);
    const db = dbWithCaller(["lexoffice.sync"], {
      ...baseTables(),
      lexoffice_company_settings: [a.settings, b.settings],
      credentials: [a.credential, b.credential],
    });
    const response = await handleCompanySync(userRequest({}), {
      db,
      accessCheckFor: () => (id) => Promise.resolve(id === COMPANY_ID),
      readerFor: () => readerOf({}),
    });
    const { results } = await response.json();
    assertEquals(results.map((r: { companyId: string }) => r.companyId), [COMPANY_ID]);
    assertEquals(results[0].triggeredBy, undefined);
    assertEquals(db.tables.lexoffice_sync_log[0].triggered_by, "user");
  }));

Deno.test("a user sync is refused when the feature is off, a cron sync is not", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const a = await companyWithKey(COMPANY_ID);
    const db = dbWithCaller(["lexoffice.sync"], {
      ...baseTables(),
      lexoffice_company_settings: [a.settings],
      credentials: [a.credential],
    }, []);
    const deps = {
      db,
      accessCheckFor: () => () => Promise.resolve(true),
      readerFor: () => readerOf({ open: [entry("v1", "open")] }),
    };
    const refused = await handleCompanySync(userRequest({ companyId: COMPANY_ID }), deps);
    assertEquals(refused.status, 403);
    assertEquals((await refused.json()).error, "This feature is switched off for this workspace.");
    assertEquals(db.tables.lexoffice_sync_log.length, 0);

    const cron = await handleCompanySync(cronRequest({}, "vault-secret"), deps);
    assertEquals(cron.status, 200);
    assertEquals((await cron.json()).results[0].status, "success");
  }));

Deno.test("a sync runs when the feature is on", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const a = await companyWithKey(COMPANY_ID);
    const db = dbWithCaller(["lexoffice.sync"], {
      ...baseTables(),
      lexoffice_company_settings: [a.settings],
      credentials: [a.credential],
    });
    const response = await handleCompanySync(userRequest({ companyId: COMPANY_ID }), {
      db,
      accessCheckFor: () => () => Promise.resolve(true),
      readerFor: () => readerOf({ open: [entry("v1", "open")] }),
    });
    assertEquals((await response.json()).results[0].status, "success");
  }));

Deno.test("invoices without a customer, or with another company's customer, are counted as an error", async () => {
  const tables = baseTables();
  tables.customers.push({
    id: "other",
    company_id: OTHER_COMPANY_ID,
    accounting_external_id: "contact-foreign",
    deleted_at: null,
  });
  const db = fakeDb({ tables });
  const reader = readerOf({
    open: [
      entry("v1", "open", { contactId: null }),
      entry("v2", "open", { contactId: "contact-foreign" }),
      entry("v3", "open"),
    ],
  });
  const outcome = await syncCompanyInvoices(COMPANY_ID, reader, syncStoreFor(db, COMPANY_ID), FAR);
  assertEquals(outcome.invoicesSynced, 1);
  assertEquals(outcome.failures, [
    "2 invoices have no customer in this company (for example RE-v1, RE-v2)",
  ]);

  const single = await syncCompanyInvoices(
    COMPANY_ID,
    readerOf({ open: [entry("v9", "open", { contactId: null })] }),
    syncStoreFor(fakeDb({ tables: baseTables() }), COMPANY_ID),
    FAR,
  );
  assertEquals(single.failures, ["1 invoice has no customer in this company (for example RE-v9)"]);
});

Deno.test("a run with invoices without a customer is logged as an error with the number", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const a = await companyWithKey(COMPANY_ID);
    const db = dbWithCaller(["lexoffice.sync"], {
      ...baseTables(),
      lexoffice_company_settings: [a.settings],
      credentials: [a.credential],
    });
    const result = await runCompanySync(
      db,
      COMPANY_ID,
      "user",
      FAR,
      () => readerOf({ open: [entry("v1", "open", { contactId: null })] }),
    );
    assertEquals(result.status, "error");
    assert(result.error?.includes("1 invoice has no customer in this company"));
    assertEquals(db.tables.lexoffice_sync_log.length, 1);
  }));

Deno.test("the deadline is checked before every entry and stops the run", async () => {
  const db = fakeDb({ tables: baseTables() });
  let now = 1_000;
  const reader = readerOf({
    open: [entry("v1", "open"), entry("v2", "open"), entry("v3", "open")],
  });
  const store = syncStoreFor(db, COMPANY_ID);
  const saving = store.saveInvoice;
  store.saveInvoice = async (existing, values) => {
    now += 600;
    await saving(existing, values);
  };
  const outcome = await syncCompanyInvoices(COMPANY_ID, reader, store, 2_000, () => now);
  assertEquals(outcome.invoicesSynced, 2);
  assert(outcome.failures.some((failure) => failure.includes("time limit")));
  assertEquals(db.tables.outgoing_invoices.length, 2);
});

Deno.test("a budget that runs out still writes exactly one log row, as an error", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const a = await companyWithKey(COMPANY_ID);
    const db = dbWithCaller([], {
      ...baseTables(),
      lexoffice_company_settings: [a.settings],
      credentials: [a.credential],
    });
    let now = 0;
    const response = await handleCompanySync(cronRequest({}, "vault-secret"), {
      db,
      accessCheckFor: () => () => Promise.resolve(true),
      budgetMs: 1_000,
      clock: () => now,
      readerFor: () => ({
        ...readerOf({ open: [entry("v1", "open"), entry("v2", "open")] }),
        contact: (id) => {
          now += 5_000;
          return readerOf({}).contact(id);
        },
      }),
    });
    const { results } = await response.json();
    assertEquals(results[0].status, "error");
    assertEquals(db.tables.lexoffice_sync_log.length, 1);
    assertEquals(db.tables.lexoffice_sync_log[0].status, "error");
  }));

Deno.test("dunning is looked up for at most 100 chased invoices, least recently refreshed first, and the rest is a note", async () => {
  const tables = baseTables();
  tables.customers.push({
    id: "c1",
    company_id: COMPANY_ID,
    accounting_external_id: "contact-1",
    deleted_at: null,
  });
  tables.outgoing_invoices.push({
    id: "row-fresh",
    accounting_external_id: "o0",
    company_id: COMPANY_ID,
    last_sync_at: "2026-12-24T00:00:00.000Z",
    deleted_at: null,
  });
  const db = fakeDb({ tables });
  const overdue = Array.from({ length: 103 }, (_, index) => entry(`o${index}`, "overdue"));
  const calm = [
    entry("p1", "paid"),
    entry("d1", "draft"),
    entry("x1", "voided"),
    entry("f1", "open", { dueDate: "2999-01-01T00:00:00.000+01:00" }),
  ];
  const looked: string[] = [];
  const reader = {
    ...readerOf({ overdue, paid: [calm[0]], draft: [calm[1]], voided: [calm[2]], open: [calm[3]] }),
    latestDunning: (id: string) => {
      looked.push(id);
      return Promise.resolve({ level: 1, dueDate: "2026-04-01" });
    },
  };
  const outcome = await syncCompanyInvoices(COMPANY_ID, reader, syncStoreFor(db, COMPANY_ID), FAR);
  assertEquals(looked.length, 100);
  assert(!looked.includes("o0"));
  assertEquals(outcome.invoicesSynced, 107);
  assertEquals(outcome.failures, []);
  assertEquals(outcome.notes, [
    "Reminder levels were not refreshed for 3 invoices. They are refreshed on the next run.",
  ]);
});

Deno.test("a run with only a note is logged as success with the note", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const a = await companyWithKey(COMPANY_ID);
    const db = dbWithCaller(["lexoffice.sync"], {
      ...baseTables(),
      lexoffice_company_settings: [a.settings],
      credentials: [a.credential],
    });
    const overdue = Array.from({ length: 101 }, (_, index) => entry(`o${index}`, "overdue"));
    const result = await runCompanySync(db, COMPANY_ID, "user", FAR, () => readerOf({ overdue }));
    assertEquals(result.status, "success");
    assertEquals(
      result.note,
      "Reminder levels were not refreshed for 1 invoice. They are refreshed on the next run.",
    );
    assertEquals(result.error, undefined);
    assertEquals(db.tables.lexoffice_sync_log[0].status, "success");
    assertEquals(db.tables.lexoffice_sync_log[0].error_message, result.note);
  }));

Deno.test("more than five invoices without a customer list only five numbers and stay short", async () => {
  const many = Array.from(
    { length: 32 },
    (_, index) => entry(`n${index}`, "open", { contactId: null }),
  );
  const outcome = await syncCompanyInvoices(
    COMPANY_ID,
    readerOf({ open: many }),
    syncStoreFor(fakeDb({ tables: baseTables() }), COMPANY_ID),
    FAR,
  );
  assertEquals(outcome.failures, [
    "32 invoices have no customer in this company (for example RE-n0, RE-n1, RE-n2, RE-n3, RE-n4)",
  ]);
  const longNumbers = Array.from(
    { length: 5 },
    (_, index) => entry(`m${index}`, "open", { contactId: null, voucherNumber: "X".repeat(300) }),
  );
  const long = await syncCompanyInvoices(
    COMPANY_ID,
    readerOf({ open: longNumbers }),
    syncStoreFor(fakeDb({ tables: baseTables() }), COMPANY_ID),
    FAR,
  );
  assert(long.failures[0].length < 500);
});

Deno.test("a database save failure gets its own wording and never leaks the raw text", async () => {
  const db = fakeDb({
    tables: baseTables(),
    failOn: (table, operation) =>
      table === "outgoing_invoices" && operation === "insert"
        ? { message: 'new row violates check constraint "secret_name"' }
        : undefined,
  });
  const outcome = await syncCompanyInvoices(
    COMPANY_ID,
    readerOf({ open: [entry("v1", "open")] }),
    syncStoreFor(db, COMPANY_ID),
    FAR,
  );
  assertEquals(outcome.failures, ["Invoice RE-v1 could not be saved in the Hub"]);

  const customerDb = fakeDb({
    tables: baseTables(),
    failOn: (table, operation) =>
      table === "customers" && operation === "insert"
        ? { message: "permission denied" }
        : undefined,
  });
  const customerOutcome = await syncCompanyInvoices(
    COMPANY_ID,
    readerOf({ open: [entry("v1", "open")] }),
    syncStoreFor(customerDb, COMPANY_ID),
    FAR,
  );
  assertEquals(customerOutcome.failures, [
    "The customer of invoice RE-v1 could not be saved in the Hub",
  ]);
});

Deno.test("a LexOffice transport error keeps the could not be reached wording", async () => {
  const outcome = await syncCompanyInvoices(
    COMPANY_ID,
    readerOf({ open: new Error("fetch failed") }),
    syncStoreFor(fakeDb({ tables: baseTables() }), COMPANY_ID),
    FAR,
  );
  assert(outcome.failures[0].includes("Lexoffice could not be reached"));
});
