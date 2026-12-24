import { assert, assertEquals, assertThrows } from "jsr:@std/assert@1";
import { HttpError } from "./lexoffice-http.ts";
import { draftTotals, parseDraftRequest } from "./lexoffice-draft.ts";
import { roundToCents } from "./lexoffice-draft.ts";
import { handleDraftCreate } from "./lexoffice-draft-handler.ts";
import { companyKeyChannel } from "./lexoffice-client.ts";
import {
  COMPANY_ID,
  CUSTOMER_ID,
  dbWithCaller,
  json,
  LIVE_FEATURES,
  OTHER_COMPANY_ID,
  sealedCompanyKey,
  SECRET_KEY,
  TENANT_KEY,
  userRequest,
  withEnv,
  withFetch,
} from "./test-support.ts";

const today = new Date("2026-12-24T10:00:00Z");
const line = {
  description: "Consulting",
  quantity: 2,
  unitName: "Hour",
  unitPriceNet: 100,
  vatRate: 19,
};
const goodBody = {
  companyId: COMPANY_ID,
  customerId: CUSTOMER_ID,
  voucherDate: "2026-12-24",
  lineItems: [line],
};
const RATES = [0, 7, 19];

function refused(body: Record<string, unknown>) {
  try {
    parseDraftRequest(body, RATES, today);
  } catch (error) {
    assert(error instanceof HttpError);
    assertEquals(error.status, 400);
    return error.message;
  }
  throw new Error(`accepted ${JSON.stringify(body)}`);
}

Deno.test("a valid request parses and totals are rounded", () => {
  const { request, totals } = parseDraftRequest({ ...goodBody, paymentTermDays: 14 }, RATES, today);
  assertEquals(request.paymentTermDays, 14);
  assertEquals(totals.amountNet, 200);
  assertEquals(totals.amountGross, 238);
});

Deno.test("invalid requests are refused", () => {
  refused({ ...goodBody, lineItems: [] });
  refused({ ...goodBody, lineItems: undefined });
  refused({ ...goodBody, lineItems: [{ ...line, quantity: 0 }] });
  refused({ ...goodBody, lineItems: [{ ...line, quantity: -1 }] });
  refused({ ...goodBody, lineItems: [{ ...line, quantity: "2" }] });
  refused({ ...goodBody, lineItems: [{ ...line, vatRate: 5 }] });
  refused({ ...goodBody, lineItems: [{ ...line, description: "  " }] });
  refused({ ...goodBody, lineItems: [{ ...line, unitName: "" }] });
  refused({ ...goodBody, lineItems: [{ ...line, unitPriceNet: Infinity }] });
  refused({ ...goodBody, lineItems: [null] });
  refused({ ...goodBody, voucherDate: "2026-02-30" });
  refused({ ...goodBody, voucherDate: "24.12.2026" });
  refused({ ...goodBody, voucherDate: "1999-12-31" });
  refused({ ...goodBody, voucherDate: "2028-01-01" });
  refused({ ...goodBody, paymentTermDays: -1 });
  refused({ ...goodBody, paymentTermDays: 1.5 });
  refused({ ...goodBody, paymentTermDays: 366 });
  refused({ ...goodBody, companyId: "x" });
  refused({ ...goodBody, customerId: undefined });
});

Deno.test("a negative line is allowed only while the total stays at or above zero", () => {
  const downPayment = { ...line, description: "Down payment", quantity: 1, unitPriceNet: -50 };
  const ok = parseDraftRequest({ ...goodBody, lineItems: [line, downPayment] }, RATES, today);
  assertEquals(ok.totals.amountNet, 150);
  refused({ ...goodBody, lineItems: [line, { ...downPayment, unitPriceNet: -500 }] });
  assertEquals(draftTotals([{ ...line, unitPriceNet: -1, quantity: 1 }]).amountNet, -1);
});

Deno.test("rates from the client's own table are used", () => {
  parseDraftRequest({ ...goodBody, lineItems: [{ ...line, vatRate: 20 }] }, [0, 20], today);
  assertThrows(() => parseDraftRequest(goodBody, [0, 20], today), HttpError);
});

Deno.test("the handler reads the allowed rates from the vat_rates table", async () => {
  const db = draftDb();
  db.tables.vat_rates.push({ country: "DE", rate: "20.00", is_active: true, deleted_at: null });
  await withCompanyKey(db);
  const response = await handleDraftCreate(userRequest(goodBody), handlerDeps(db));
  assertEquals(response.status, 400);
});

function draftDb(
  options: { withKey?: boolean; accountingId?: string | null; customerCompany?: string } = {},
) {
  return dbWithCaller(["outgoing_invoices.create_draft"], {
    lexoffice_company_settings: [{ company_id: COMPANY_ID, is_enabled: options.withKey !== false }],
    credentials: [],
    vat_rates: [],
    customers: [{
      id: CUSTOMER_ID,
      company_id: options.customerCompany ?? COMPANY_ID,
      name: "Acme GmbH",
      is_company: true,
      address_street: "Main St 1",
      address_zip: "10115",
      address_city: "Berlin",
      address_country_code: "DE",
      accounting_external_id: options.accountingId === undefined
        ? "contact-1"
        : options.accountingId,
      deleted_at: null,
    }],
    outgoing_invoices: [],
  });
}

async function withCompanyKey(db: ReturnType<typeof draftDb>) {
  db.tables.credentials.push({
    channel_key: companyKeyChannel(COMPANY_ID),
    name: "LEXOFFICE_API_KEY",
    value: await sealedCompanyKey(COMPANY_ID),
  });
}

const handlerDeps = (db: ReturnType<typeof draftDb>, allowed = true) => ({
  db,
  accessCheckFor: () => () => Promise.resolve(allowed),
  defaults: () =>
    Promise.resolve({ country: "DE", paymentTermLabelTemplate: "Pay within {{days}} days." }),
  now: () => today,
  retryDelayMs: 0,
});

Deno.test("happy path: creates a draft in LexOffice and the local row, without leaking the key", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const db = draftDb();
    await withCompanyKey(db);
    let sent: { url: string; body: Record<string, unknown> } | undefined;
    await withFetch((url, init) => {
      if (url.pathname === "/v1/invoices") {
        sent = { url: url.toString(), body: JSON.parse(String(init.body)) };
        assertEquals(
          (init.headers as Record<string, string>).Authorization,
          `Bearer ${SECRET_KEY}`,
        );
        return json({ id: "voucher-1" }, 201);
      }
    }, async () => {
      const response = await handleDraftCreate(
        userRequest({ ...goodBody, paymentTermDays: 14 }),
        handlerDeps(db),
      );
      assertEquals(response.status, 200);
      const text = await response.text();
      assert(!text.includes(SECRET_KEY));
      const body = JSON.parse(text);
      assertEquals(body.lexofficeVoucherId, "voucher-1");
      assert(body.outgoingInvoiceId);
    });
    assert(!sent!.url.includes("finalize"));
    assertEquals(sent!.body.voucherDate, "2026-12-24T12:00:00.000Z");
    assertEquals((sent!.body.address as { contactId: string }).contactId, "contact-1");
    assertEquals(
      (sent!.body.paymentConditions as { paymentTermLabel: string }).paymentTermLabel,
      "Pay within 14 days.",
    );
    const row = db.tables.outgoing_invoices[0];
    assertEquals(row.accounting_external_id, "voucher-1");
    assertEquals(row.status, "draft");
    assertEquals(row.source, "app");
    assertEquals(row.amount_net, 200);
    assertEquals(row.amount_gross, 238);
    assertEquals(row.due_date, "2027-01-07");
    assertEquals(row.company_id, COMPANY_ID);
    assertEquals(row.customer_id, CUSTOMER_ID);
  }));

Deno.test("without a switched-on company key nothing is sent", async () => {
  const db = draftDb({ withKey: false });
  const response = await handleDraftCreate(userRequest(goodBody), handlerDeps(db));
  assertEquals(response.status, 400);
  assertEquals(db.tables.outgoing_invoices.length, 0);
});

Deno.test("permission, access and customer ownership are enforced", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const noPermission = draftDb();
    noPermission.tables.role_permissions = [];
    assertEquals(
      (await handleDraftCreate(userRequest(goodBody), handlerDeps(noPermission))).status,
      403,
    );

    const noAccess = draftDb();
    await withCompanyKey(noAccess);
    assertEquals(
      (await handleDraftCreate(userRequest(goodBody), handlerDeps(noAccess, false))).status,
      403,
    );

    const foreign = draftDb({ customerCompany: OTHER_COMPANY_ID });
    await withCompanyKey(foreign);
    assertEquals(
      (await handleDraftCreate(userRequest(goodBody), handlerDeps(foreign))).status,
      404,
    );
  }));

Deno.test("a customer without a LexOffice contact is created there first and the id is stored", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const db = draftDb({ accountingId: null });
    await withCompanyKey(db);
    await withFetch((url, init) => {
      if (url.pathname === "/v1/contacts" && init.method !== "POST") return json({ content: [] });
      if (url.pathname === "/v1/contacts") return json({ id: "new-contact" }, 201);
      if (url.pathname === "/v1/invoices") {
        assertEquals(JSON.parse(String(init.body)).address.contactId, "new-contact");
        return json({ id: "voucher-2" }, 201);
      }
    }, async () => {
      const response = await handleDraftCreate(userRequest(goodBody), handlerDeps(db));
      assertEquals(response.status, 200);
    });
    assertEquals(db.tables.customers[0].accounting_external_id, "new-contact");
  }));

Deno.test("a customer with no contact and no address is refused before LexOffice is called", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const db = draftDb({ accountingId: null });
    db.tables.customers[0].address_street = null;
    await withCompanyKey(db);
    const response = await handleDraftCreate(userRequest(goodBody), handlerDeps(db));
    assertEquals(response.status, 400);
  }));

Deno.test("a contact that is gone in LexOffice clears the id and answers 409", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const db = draftDb();
    await withCompanyKey(db);
    await withFetch((url) => {
      if (url.pathname === "/v1/invoices") {
        return json({ message: "The referenced entity with the id contact-1 does not exist" }, 406);
      }
    }, async () => {
      const response = await handleDraftCreate(userRequest(goodBody), handlerDeps(db));
      assertEquals(response.status, 409);
      assert((await response.json()).error.includes("no longer exists in LexOffice"));
    });
    assertEquals(db.tables.customers[0].accounting_external_id, null);
    assertEquals(db.tables.outgoing_invoices.length, 0);
  }));

Deno.test("if the local save fails after LexOffice accepted, the error names the LexOffice id", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const db = draftDb();
    await withCompanyKey(db);
    const failing = {
      ...db,
      from: (table: string) => {
        if (table === "outgoing_invoices") {
          const failure = { message: "disk full" };
          const failingInsert = {
            select: () => failingInsert,
            single: () => Promise.resolve({ data: null, error: failure }),
          };
          const real = db.from(table);
          return new Proxy(real, {
            get: (target, property) =>
              property === "insert"
                ? () => failingInsert
                // deno-lint-ignore no-explicit-any
                : (target as any)[property].bind(target),
          });
        }
        return db.from(table);
      },
    };
    await withFetch(
      (url) => url.pathname === "/v1/invoices" ? json({ id: "voucher-9" }, 201) : undefined,
      async () => {
        const response = await handleDraftCreate(userRequest(goodBody), {
          ...handlerDeps(db),
          db: failing,
        });
        assertEquals(response.status, 500);
        const text = await response.text();
        assert(text.includes("voucher-9"));
        assert(!text.includes("disk full"));
        assert(!text.includes(SECRET_KEY));
      },
    );
  }));

Deno.test("a LexOffice rejection becomes a plain message", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const db = draftDb();
    await withCompanyKey(db);
    await withFetch(
      (url) => url.pathname === "/v1/invoices" ? json({ message: "x" }, 500) : undefined,
      async () => {
        const response = await handleDraftCreate(userRequest(goodBody), handlerDeps(db));
        assertEquals(response.status, 502);
        assert((await response.json()).error.includes("temporarily unavailable"));
      },
    );
    assertEquals(db.tables.outgoing_invoices.length, 0);
  }));

function browserRule(lines: { quantity: number; unitPriceNet: number; vatRate: number }[]) {
  let net = 0;
  let gross = 0;
  for (const one of lines) {
    const lineNet = roundToCents(one.quantity * one.unitPriceNet);
    net += lineNet;
    gross += lineNet + roundToCents((lineNet * one.vatRate) / 100);
  }
  return { net: roundToCents(net), gross: roundToCents(gross) };
}

Deno.test("totals round each line net and each line tax to cents, then sum", () => {
  const tiny = { ...line, quantity: 1, unitPriceNet: 0.005, vatRate: 19 };
  const three = draftTotals([tiny, tiny, tiny]);
  assertEquals(three.amountNet, 0.03);
  assertEquals(three.amountGross, 0.03);

  const odd = { ...line, quantity: 7, unitPriceNet: 1.995, vatRate: 7 };
  const single = draftTotals([odd]);
  assertEquals(single.amountNet, 13.97);
  assertEquals(single.amountGross, 14.95);

  const mixed = [tiny, tiny, tiny, odd];
  const totals = draftTotals(mixed);
  const expected = browserRule(mixed);
  assertEquals(totals.amountNet, expected.net);
  assertEquals(totals.amountGross, expected.gross);
});

Deno.test("totals equal the documented rule for many generated lines", () => {
  let seed = 12345;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let run = 0; run < 200; run++) {
    const lines = Array.from({ length: 1 + Math.floor(next() * 6) }, () => ({
      ...line,
      quantity: Math.round(next() * 20000) / 1000 + 0.001,
      unitPriceNet: Math.round(next() * 100000) / 1000,
      vatRate: [0, 7, 19][Math.floor(next() * 3)],
    }));
    const totals = draftTotals(lines);
    const expected = browserRule(lines);
    assertEquals(totals.amountNet, expected.net);
    assertEquals(totals.amountGross, expected.gross);
  }
});

Deno.test("the draft is refused when its feature is switched off, before any other check", async () => {
  const db = dbWithCaller(["outgoing_invoices.create_draft"], {}, []);
  const response = await handleDraftCreate(userRequest(goodBody), handlerDeps(db as never));
  assertEquals(response.status, 403);
  assertEquals((await response.json()).error, "This feature is switched off for this workspace.");
  assertEquals(db.writes.length, 0);
});

Deno.test("the draft runs when its feature is on", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const db = draftDb();
    assertEquals(LIVE_FEATURES.includes("outgoing_invoices.create_draft"), true);
    await withCompanyKey(db);
    await withFetch(
      (url) => url.pathname === "/v1/invoices" ? json({ id: "voucher-1" }, 201) : undefined,
      async () => {
        const response = await handleDraftCreate(userRequest(goodBody), handlerDeps(db));
        assertEquals(response.status, 200);
      },
    );
  }));

Deno.test("a body over 64 KB is refused with 413, one over 20 KB but under 64 KB is read", async () => {
  const db = draftDb();
  await withCompanyKey(db);
  const many = Array.from({ length: 90 }, (_, index) => ({
    ...line,
    description: `Line ${index} ${"x".repeat(240)}`,
  }));
  const big = userRequest({ ...goodBody, lineItems: many });
  assertEquals((await big.clone().text()).length > 20_000, true);
  const accepted = await handleDraftCreate(big, handlerDeps(db));
  assertEquals(accepted.status !== 413, true);

  const huge = userRequest({ ...goodBody, note: "x".repeat(70_000) });
  const refused413 = await handleDraftCreate(huge, handlerDeps(db));
  assertEquals(refused413.status, 413);
  assertEquals((await refused413.json()).error, "The request is too large.");
});

Deno.test("a draft just created for the same customer, date and amount is refused with 409", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const db = draftDb();
    await withCompanyKey(db);
    let calls = 0;
    const route = (url: URL) => {
      if (url.pathname === "/v1/invoices") {
        calls++;
        return json({ id: `voucher-${calls}` }, 201);
      }
      return undefined;
    };
    db.tables.outgoing_invoices.push({
      company_id: COMPANY_ID,
      customer_id: CUSTOMER_ID,
      invoice_date: "2026-12-24",
      amount_gross: 238,
      source: "app",
      deleted_at: null,
      created_at: new Date(today.getTime() - 30_000).toISOString(),
    });
    await withFetch(route, async () => {
      const response = await handleDraftCreate(userRequest(goodBody), handlerDeps(db));
      assertEquals(response.status, 409);
      assertEquals(
        (await response.json()).error,
        "This draft was just created. Check the invoice list before creating it again.",
      );
      assertEquals(calls, 0);
    });
  }));

Deno.test("an older identical draft, or one with another amount, is not a duplicate", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const db = draftDb();
    await withCompanyKey(db);
    const base = {
      company_id: COMPANY_ID,
      customer_id: CUSTOMER_ID,
      invoice_date: "2026-12-24",
      source: "app",
      deleted_at: null,
    };
    db.tables.outgoing_invoices.push(
      { ...base, amount_gross: 238, created_at: new Date(today.getTime() - 120_000).toISOString() },
      { ...base, amount_gross: 999, created_at: new Date(today.getTime() - 5_000).toISOString() },
    );
    await withFetch(
      (url) => url.pathname === "/v1/invoices" ? json({ id: "voucher-1" }, 201) : undefined,
      async () => {
        const response = await handleDraftCreate(userRequest(goodBody), handlerDeps(db));
        assertEquals(response.status, 200);
      },
    );
  }));

Deno.test("a contact another request just stored is used and no second contact is created", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const db = draftDb({ accountingId: null });
    await withCompanyKey(db);
    const stale = { ...db.tables.customers[0] };
    db.tables.customers[0].accounting_external_id = "contact-from-other-request";
    let contactCalls = 0;
    let sentContactId = "";
    await withFetch((url, init) => {
      if (url.pathname.startsWith("/v1/contacts")) {
        contactCalls++;
        return json({ id: "second-contact", content: [] }, 201);
      }
      if (url.pathname === "/v1/invoices") {
        sentContactId = JSON.parse(String(init.body)).address.contactId;
        return json({ id: "voucher-1" }, 201);
      }
      return undefined;
    }, async () => {
      const racing = {
        ...db,
        from: (table: string) => {
          const real = db.from(table);
          if (table !== "customers") return real;
          let first = true;
          return new Proxy(real, {
            get: (target, property) => {
              if (property === "maybeSingle" && first) {
                first = false;
                return () => Promise.resolve({ data: stale, error: null });
              }
              // deno-lint-ignore no-explicit-any
              return (target as any)[property].bind(target);
            },
          });
        },
      };
      const response = await handleDraftCreate(userRequest(goodBody), {
        ...handlerDeps(db),
        db: racing as never,
      });
      assertEquals(response.status, 200);
    });
    assertEquals(contactCalls, 0);
    assertEquals(sentContactId, "contact-from-other-request");
  }));
