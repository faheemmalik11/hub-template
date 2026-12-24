import { assert, assertEquals, assertNotEquals } from "jsr:@std/assert@1";
import { handleCompanyKey, validApiKey } from "./lexoffice-company-key-handler.ts";
import { companyKeyChannel, storedCompanyKeyValue } from "./lexoffice-client.ts";
import {
  COMPANY_ID,
  dbWithCaller,
  SECRET_KEY,
  TENANT_KEY,
  userRequest,
  withEnv,
} from "./test-support.ts";

const allowed = () => () => Promise.resolve(true);

function setup(permissions = ["lexoffice.company_keys"]) {
  return dbWithCaller(permissions, { credentials: [], lexoffice_company_settings: [] });
}

function deps(db: ReturnType<typeof setup>, extra: Record<string, unknown> = {}) {
  return { db, accessCheckFor: allowed, tenantKey: () => TENANT_KEY, ...extra };
}

Deno.test("key shape rules", () => {
  assertEquals(validApiKey("  abcd-1234-efgh  "), "abcd-1234-efgh");
  assertEquals(validApiKey("short"), null);
  assertEquals(validApiKey("has a space inside"), null);
  assertEquals(validApiKey("x".repeat(201)), null);
  assertEquals(validApiKey(12345678), null);
  assertEquals(validApiKey(""), null);
});

Deno.test("without the key permission nothing is stored", async () => {
  const db = setup([]);
  const response = await handleCompanyKey(
    userRequest({ action: "save", companyId: COMPANY_ID, apiKey: SECRET_KEY }),
    deps(db),
  );
  assertEquals(response.status, 403);
  assertEquals(db.writes.length, 0);
});

Deno.test("a caller without access to the company is refused", async () => {
  const db = setup();
  const response = await handleCompanyKey(
    userRequest({ action: "save", companyId: COMPANY_ID, apiKey: SECRET_KEY }),
    deps(db, { accessCheckFor: () => () => Promise.resolve(false) }),
  );
  assertEquals(response.status, 403);
  assertEquals(db.writes.length, 0);
});

Deno.test("bad requests are refused with a plain message", async () => {
  const db = setup();
  for (
    const body of [
      { action: "explode", companyId: COMPANY_ID },
      { action: "save", companyId: "nope", apiKey: SECRET_KEY },
      { action: "save", companyId: COMPANY_ID, apiKey: "tiny" },
      { action: "save", companyId: COMPANY_ID },
      { action: "update", companyId: COMPANY_ID },
      { action: "update", companyId: COMPANY_ID, isEnabled: "yes" },
      { action: "update", companyId: COMPANY_ID, note: "x".repeat(501) },
    ]
  ) {
    const response = await handleCompanyKey(userRequest(body), deps(db));
    assertEquals(response.status, 400, JSON.stringify(body));
  }
  assertEquals(db.writes.length, 0);
});

Deno.test("save seals the key, stores settings and never returns the key", async () => {
  const db = setup();
  const response = await handleCompanyKey(
    userRequest({
      action: "save",
      companyId: COMPANY_ID,
      apiKey: `  ${SECRET_KEY}  `,
      isEnabled: true,
      note: " main ",
    }),
    deps(db),
  );
  assertEquals(response.status, 200);
  const text = await response.text();
  assert(!text.includes(SECRET_KEY));
  const body = JSON.parse(text);
  assertEquals(body.ok, true);
  assertEquals(body.settings.companyId, COMPANY_ID);
  assertEquals(body.settings.isEnabled, true);
  assertEquals(body.settings.note, "main");
  assert(typeof body.settings.keySavedAt === "string");

  const stored = db.tables.credentials[0];
  assertEquals(stored.channel_key, companyKeyChannel(COMPANY_ID));
  assert((stored.value as string).startsWith("v2."));
  assertNotEquals(stored.value, SECRET_KEY);
  assertEquals(db.tables.lexoffice_company_settings[0].updated_by, "caller@example.com");
  await withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    assertEquals(await storedCompanyKeyValue(db, COMPANY_ID), SECRET_KEY);
  });
});

Deno.test("save without a tenant secret fails without storing anything", async () => {
  const db = setup();
  const response = await handleCompanyKey(
    userRequest({ action: "save", companyId: COMPANY_ID, apiKey: SECRET_KEY }),
    deps(db, { tenantKey: () => undefined }),
  );
  assert(response.status >= 500 || response.status === 502);
  assertEquals(db.tables.credentials.length, 0);
  assert(!(await response.text()).includes(SECRET_KEY));
});

Deno.test("update switches on only when a key is stored, and keeps the saved time", async () => {
  const db = setup();
  const refused = await handleCompanyKey(
    userRequest({ action: "update", companyId: COMPANY_ID, isEnabled: true }),
    deps(db),
  );
  assertEquals(refused.status, 400);

  await handleCompanyKey(
    userRequest({ action: "save", companyId: COMPANY_ID, apiKey: SECRET_KEY }),
    deps(db),
  );
  const savedAt = db.tables.lexoffice_company_settings[0].key_saved_at;
  const response = await handleCompanyKey(
    userRequest({ action: "update", companyId: COMPANY_ID, isEnabled: true, note: "ok" }),
    deps(db),
  );
  const body = await response.json();
  assertEquals(body.settings.isEnabled, true);
  assertEquals(body.settings.note, "ok");
  assertEquals(body.settings.keySavedAt, savedAt);
});

Deno.test("remove deletes the key and switches the company off", async () => {
  const db = setup();
  await handleCompanyKey(
    userRequest({ action: "save", companyId: COMPANY_ID, apiKey: SECRET_KEY, isEnabled: true }),
    deps(db),
  );
  const response = await handleCompanyKey(
    userRequest({ action: "remove", companyId: COMPANY_ID }),
    deps(db),
  );
  const body = await response.json();
  assertEquals(db.tables.credentials.length, 0);
  assertEquals(body.settings.isEnabled, false);
  assertEquals(body.settings.keySavedAt, null);
});

Deno.test("test reports ok or a plain failure without storing or echoing the key", async () => {
  const db = setup();
  const good = await handleCompanyKey(
    userRequest({ action: "test", companyId: COMPANY_ID, apiKey: SECRET_KEY }),
    deps(db, { probe: () => Promise.resolve() }),
  );
  assertEquals((await good.json()).ok, true);

  const bad = await handleCompanyKey(
    userRequest({ action: "test", companyId: COMPANY_ID, apiKey: SECRET_KEY }),
    deps(db, { probe: () => Promise.reject(new Error("Lexoffice refused the API key")) }),
  );
  const text = await bad.text();
  assert(!text.includes(SECRET_KEY));
  const body = JSON.parse(text);
  assertEquals(body.ok, false);
  assert(body.message.includes("did not accept"));
  assertEquals(db.writes.length, 0);

  const none = await handleCompanyKey(
    userRequest({ action: "test", companyId: COMPANY_ID }),
    deps(db),
  );
  assertEquals(none.status, 400);
});

Deno.test("with the feature off nothing is stored, even for a caller with the permission", async () => {
  const db = dbWithCaller(["lexoffice.company_keys"], {
    credentials: [],
    lexoffice_company_settings: [],
  }, []);
  const response = await handleCompanyKey(
    userRequest({ action: "save", companyId: COMPANY_ID, apiKey: SECRET_KEY }),
    deps(db as never),
  );
  assertEquals(response.status, 403);
  assertEquals((await response.json()).error, "This feature is switched off for this workspace.");
  assertEquals(db.writes.length, 0);
});

Deno.test("removing a key for a company that has no row answers ok", async () => {
  const db = setup();
  const response = await handleCompanyKey(
    userRequest({ action: "remove", companyId: COMPANY_ID }),
    deps(db),
  );
  assertEquals(response.status, 200);
  assertEquals((await response.json()).settings.isEnabled, false);
});

Deno.test("removing a key whose settings row is gone still deletes the orphaned credential", async () => {
  const db = setup();
  db.tables.credentials.push({
    channel_key: companyKeyChannel(COMPANY_ID),
    name: "LEXOFFICE_API_KEY",
    value: "orphan",
  });
  const response = await handleCompanyKey(
    userRequest({ action: "remove", companyId: COMPANY_ID }),
    deps(db),
  );
  assertEquals(response.status, 200);
  assertEquals(db.tables.credentials.length, 0);
});
