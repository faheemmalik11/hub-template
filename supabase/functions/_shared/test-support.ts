import { type FakeDb, fakeDb } from "./fake-db.ts";
import { sealForChannel } from "./sealed.ts";
import { companyKeyChannel, LEXOFFICE_KEY_NAME } from "./lexoffice-client.ts";

export const COMPANY_ID = "11111111-1111-4111-8111-111111111111";
export const OTHER_COMPANY_ID = "22222222-2222-4222-8222-222222222222";
export const CUSTOMER_ID = "33333333-3333-4333-8333-333333333333";
export const CALLER_EMAIL = "caller@example.com";
export const SECRET_KEY = "super-secret-lexoffice-key-0001";

const tenantKeyBytes = new Uint8Array(32).fill(7);
export const TENANT_KEY = btoa(String.fromCharCode(...tenantKeyBytes))
  .replace(/\+/g, "-")
  .replace(/\//g, "_")
  .replace(/=+$/, "");

export function bearerFor(claims: Record<string, unknown>): string {
  const encode = (value: unknown) =>
    btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `Bearer ${encode({ alg: "none" })}.${encode(claims)}.sig`;
}

export function userRequest(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("http://localhost/fn", {
    method: "POST",
    headers: {
      Authorization: bearerFor({ email: CALLER_EMAIL, role: "authenticated" }),
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

export function cronRequest(body: unknown, secret: string | null): Request {
  return new Request("http://localhost/fn", {
    method: "POST",
    headers: {
      Authorization: bearerFor({ role: "service_role" }),
      ...(secret === null ? {} : { "x-sync-secret": secret }),
    },
    body: JSON.stringify(body),
  });
}

export async function sealedCompanyKey(companyId: string, key = SECRET_KEY): Promise<string> {
  return await sealForChannel(key, TENANT_KEY, companyKeyChannel(companyId), LEXOFFICE_KEY_NAME);
}

export const LIVE_FEATURES = [
  "outgoing_invoices.lexoffice_tab",
  "outgoing_invoices.create_draft",
];

export function dbWithCaller(
  permissions: string[],
  extra: Record<string, Record<string, unknown>[]> = {},
  liveFeatures: string[] = LIVE_FEATURES,
): FakeDb {
  return fakeDb({
    tables: {
      app_users: [{
        id: "u1",
        name: "Caller",
        email: CALLER_EMAIL,
        is_active: true,
        role_id: "r1",
      }],
      role_permissions: permissions.map((permission_key) => ({ role_id: "r1", permission_key })),
      user_permissions: [],
      ...extra,
    },
    rpc: {
      lexoffice_sync_secret_matches: (args) => args.p_secret === "vault-secret",
      live_features: () => liveFeatures.map((key) => ({ key })),
    },
  });
}

export function withEnv<T>(values: Record<string, string>, run: () => Promise<T>): Promise<T> {
  const previous: Record<string, string | undefined> = {};
  for (const [name, value] of Object.entries(values)) {
    previous[name] = Deno.env.get(name);
    Deno.env.set(name, value);
  }
  return run().finally(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  });
}

export type FetchRoute = (url: URL, init: RequestInit) => Response | Promise<Response> | undefined;

export async function withFetch<T>(route: FetchRoute, run: () => Promise<T>): Promise<T> {
  const original = globalThis.fetch;
  globalThis.fetch = ((input: string | URL | Request, init: RequestInit = {}) => {
    const response = route(new URL(String(input)), init);
    if (!response) {
      return Promise.resolve(new Response(`unexpected ${String(input)}`, { status: 599 }));
    }
    return Promise.resolve(response);
  }) as typeof fetch;
  try {
    return await run();
  } finally {
    globalThis.fetch = original;
  }
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
