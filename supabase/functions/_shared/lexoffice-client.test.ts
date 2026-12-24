import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { fakeDb } from "./fake-db.ts";
import { companyKeyChannel, companyLexofficeKey, enabledCompanyKey } from "./lexoffice-client.ts";
import {
  COMPANY_ID,
  OTHER_COMPANY_ID,
  sealedCompanyKey,
  TENANT_KEY,
  withEnv,
} from "./test-support.ts";
import { sealForChannel } from "./sealed.ts";

const SHARED = "shared-key-value-000001";

async function dbWith(options: { enabled?: boolean; companyKey?: boolean }) {
  const shared = await sealForChannel(SHARED, TENANT_KEY, "", "LEXOFFICE_API_KEY");
  return fakeDb({
    tables: {
      credentials: [
        { channel_key: "", name: "LEXOFFICE_API_KEY", value: shared },
        ...(options.companyKey
          ? [{
            channel_key: companyKeyChannel(COMPANY_ID),
            name: "LEXOFFICE_API_KEY",
            value: await sealedCompanyKey(COMPANY_ID, "company-key-value-0001"),
          }]
          : []),
      ],
      lexoffice_company_settings: options.enabled === undefined
        ? []
        : [{ company_id: COMPANY_ID, is_enabled: options.enabled }],
    },
  });
}

Deno.test("with no company settings the shared key is used as before", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    assertEquals(await companyLexofficeKey(await dbWith({}), COMPANY_ID), SHARED);
  }));

Deno.test("a disabled company key is ignored", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const db = await dbWith({ enabled: false, companyKey: true });
    assertEquals(await companyLexofficeKey(db, COMPANY_ID), SHARED);
    assertEquals(await enabledCompanyKey(db, COMPANY_ID), null);
  }));

Deno.test("an enabled company without a stored key falls back to the shared key", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const db = await dbWith({ enabled: true, companyKey: false });
    assertEquals(await companyLexofficeKey(db, COMPANY_ID), SHARED);
    assertEquals(await enabledCompanyKey(db, COMPANY_ID), null);
  }));

Deno.test("an enabled company key wins over the shared key", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const db = await dbWith({ enabled: true, companyKey: true });
    assertEquals(await companyLexofficeKey(db, COMPANY_ID), "company-key-value-0001");
  }));

Deno.test("another company or no company uses the shared key", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const db = await dbWith({ enabled: true, companyKey: true });
    assertEquals(await companyLexofficeKey(db, OTHER_COMPANY_ID), SHARED);
    assertEquals(await companyLexofficeKey(db, null), SHARED);
  }));

Deno.test("a company key sealed for another company does not open", () =>
  withEnv({ TENANT_SECRET_KEY: TENANT_KEY }, async () => {
    const db = await dbWith({ enabled: true });
    db.tables.credentials.push({
      channel_key: companyKeyChannel(COMPANY_ID),
      name: "LEXOFFICE_API_KEY",
      value: await sealedCompanyKey(OTHER_COMPANY_ID),
    });
    await assertRejects(() => companyLexofficeKey(db, COMPANY_ID));
  }));
