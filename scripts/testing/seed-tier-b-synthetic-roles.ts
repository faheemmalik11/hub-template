// Tier B of .dev/plans/features/local-permission-test-harness.md — a small, fixed set of synthetic
// local test users, one per role scenario the manual checklist walks through
// (.dev/plans/features/local-permission-test-harness-tier-b-checklist.md).
//
//   npx tsx scripts/testing/seed-tier-b-synthetic-roles.ts
//
// Needs, as real environment variables (never from .env — that file points at a live client
// project, and this script must never be able to reach one):
//   TEST_DATABASE_URL              postgresql://... — the local stack's own database
//   TEST_SUPABASE_URL              http://127.0.0.1:<port> — the local stack's own API
//   TEST_SUPABASE_SERVICE_ROLE_KEY the local stack's own service_role key
//
// Every write here runs over a bare `psql` connection with no `request.jwt.claims` set, so
// guard_permission_grants()/guard_role_permission_grants() (supabase/schema/0011_functions.sql)
// see an unclaimed session and skip their "you cannot grant a right you do not hold" check — the
// same reason the local-database skill's own walkthrough never logs in as anyone to seed data.
//
// Idempotent by upsert, not by drop-and-recreate: roles are upserted by name, app_users by email,
// and only their *grants* (role_permissions rows, feature_settings rows) are cleared and rewritten
// each run. A real DROP ROLE/DELETE app_users would collide with demo rows a previous manual test
// pass already created against the same synthetic user (e.g. a commission deal actually submitted
// through the UI), which only this script's own bookkeeping — not a client's catalogue — would
// need to care about.
import { execFileSync } from "node:child_process";

import { PERMISSIONS } from "@/config/permissions";
import { PRACTICE_MODE_GATING_PERMISSIONS } from "@/features/onboarding-practice/practice-mode-gating-permissions";

const DB_URL = requireEnv("TEST_DATABASE_URL");
const API_URL = requireEnv("TEST_SUPABASE_URL");
const SERVICE_KEY = requireEnv("TEST_SUPABASE_SERVICE_ROLE_KEY");

assertLocalOnly(DB_URL, "TEST_DATABASE_URL");
assertLocalOnly(API_URL, "TEST_SUPABASE_URL");

const EMAIL_DOMAIN = "tier-b-harness.local";
const PASSWORD = "local-test-1234";
const BROKER_EXTERNAL_ID = "TIER-B-BROKER-1";

type RoleSpec = {
  roleName: string;
  label: string;
  email: string;
  grant: "all" | "none" | string;
};

function slugOf(key: string): string {
  return key.replace(/[^a-z0-9]+/gi, "_").toLowerCase();
}

const isolatedKeys = Array.from(
  new Set([...PRACTICE_MODE_GATING_PERMISSIONS, PERMISSIONS.dealsSubmit]),
);

const roleSpecs: RoleSpec[] = [
  {
    roleName: "test_role_all",
    label: "Tier B harness: every permission",
    email: `test-role-all@${EMAIL_DOMAIN}`,
    grant: "all",
  },
  {
    roleName: "test_role_none",
    label: "Tier B harness: no permissions",
    email: `test-role-none@${EMAIL_DOMAIN}`,
    grant: "none",
  },
  ...isolatedKeys.map((key) => ({
    roleName: `test_role_only_${slugOf(key)}`,
    label: `Tier B harness: only ${key}`,
    email: `test-role-only-${slugOf(key).replace(/_/g, "-")}@${EMAIL_DOMAIN}`,
    grant: key,
  })),
];

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(
      `${name} is not set. This script only ever runs against a local stack — see the file header.`,
    );
    process.exit(1);
  }
  return value;
}

function assertLocalOnly(rawUrl: string, label: string): void {
  let host: string;
  try {
    host = new URL(rawUrl).hostname.toLowerCase();
  } catch {
    console.error(`${label} is not a valid URL: ${rawUrl}`);
    process.exit(1);
  }
  const isLocal = host === "127.0.0.1" || host === "localhost" || host === "::1";
  if (!isLocal) {
    console.error(
      `${label} points at host "${host}", not a local stack. This script refuses to run against ` +
        `anything but 127.0.0.1/localhost — "${host}" looks like it could be a live project ` +
        `(e.g. *.supabase.co), and this script must never touch one.`,
    );
    process.exit(1);
  }
}

function psql(sql: string): string {
  return execFileSync(
    "psql",
    [DB_URL, "-v", "ON_ERROR_STOP=1", "-X", "-q", "-t", "-A", "-F", "\t", "-c", sql],
    {
      encoding: "utf8",
    },
  );
}

function psqlRows(sql: string): string[] {
  return psql(sql)
    .split("\n")
    .map((row) => row.trim())
    .filter(Boolean);
}

function sqlLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

async function findExistingAuthUserId(email: string): Promise<string | null> {
  const rows = psqlRows(
    `select id from auth.users where lower(email) = lower(${sqlLiteral(email)});`,
  );
  return rows[0] ?? null;
}

async function createOrUpdateAuthUser(email: string): Promise<string> {
  const existingId = await findExistingAuthUserId(email);
  if (existingId) {
    const res = await fetch(`${API_URL}/auth/v1/admin/users/${existingId}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${SERVICE_KEY}`,
        apikey: SERVICE_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ password: PASSWORD, email_confirm: true }),
    });
    if (!res.ok) {
      throw new Error(`Failed to refresh auth user ${email}: ${res.status} ${await res.text()}`);
    }
    return existingId;
  }

  const res = await fetch(`${API_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${SERVICE_KEY}`,
      apikey: SERVICE_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password: PASSWORD, email_confirm: true }),
  });
  if (!res.ok) {
    throw new Error(`Failed to create auth user ${email}: ${res.status} ${await res.text()}`);
  }
  const body = (await res.json()) as { id: string };
  return body.id;
}

async function main(): Promise<void> {
  console.log(`Seeding Tier B synthetic roles against ${new URL(DB_URL).hostname} ...`);

  psql(
    `insert into public.feature_settings (feature_key, enabled)
       select key, true from public.permissions
     on conflict (feature_key) do update set enabled = true;`,
  );
  console.log(
    "Entitlement maxed out for every permission key (same principle as Tier A's A2 sweep) so role grants are the only variable under test.",
  );

  const created: { roleName: string; email: string; appUserId: string }[] = [];

  for (const spec of roleSpecs) {
    const [roleId] = psqlRows(
      `insert into public.roles (name, label, assignable, administers, protected, sort_order)
       values (${sqlLiteral(spec.roleName)}, ${sqlLiteral(spec.label)}, true, false, false, 9000)
       on conflict (name) do update
          set label = excluded.label, assignable = excluded.assignable,
              administers = excluded.administers, protected = excluded.protected,
              sort_order = excluded.sort_order
       returning id;`,
    );

    psql(`delete from public.role_permissions where role_id = ${sqlLiteral(roleId)};`);

    if (spec.grant === "all") {
      psql(
        `insert into public.role_permissions (role_id, permission_key)
         select ${sqlLiteral(roleId)}, key from public.permissions;`,
      );
    } else if (spec.grant !== "none") {
      // The route guard keys every screen off its own page permission (featureKeyForPath in
      // src/config/routes.ts), and catalogue.sql's "every role gets every module/page/section by
      // default" cross-join only ever ran against the roles that existed when it was applied, not
      // these synthetic ones created afterwards — so an isolated action with no ancestor page
      // grant would make the whole screen read "access denied" and there would be nothing to
      // click, for a reason that has nothing to do with the one key actually under test.
      // page.overview and page.onboarding_tour are added as their own seeds, not reached by
      // walking the one key's own ancestors, because every practice exercise starts from the First
      // Steps card on "/" (src/routes/index.tsx) and runs inside /onboarding-tour
      // (src/routes/onboarding-tour/index.tsx) — a different branch of the permission tree
      // entirely from page.incoming_invoices/page.commission_deals/page.payment_file.
      psql(
        `insert into public.role_permissions (role_id, permission_key)
         with recursive closure (key) as (
           select unnest(array[${sqlLiteral(spec.grant)}, 'page.overview', 'page.onboarding_tour'])
           union
           select p.parent_key
             from public.permissions p
             join closure c on p.key = c.key
            where p.parent_key is not null
         )
         select ${sqlLiteral(roleId)}, key from closure;`,
      );
    }

    const [appUserId] = psqlRows(
      `insert into public.app_users (email, name, role_id, is_active)
       values (${sqlLiteral(spec.email)}, ${sqlLiteral(spec.label)}, ${sqlLiteral(roleId)}, true)
       on conflict (lower(email)) do update
          set name = excluded.name, role_id = excluded.role_id, is_active = true
       returning id;`,
    );

    const authUserId = await createOrUpdateAuthUser(spec.email);
    psql(
      `update public.app_users set auth_user_id = ${sqlLiteral(authUserId)} where id = ${sqlLiteral(appUserId)};`,
    );

    created.push({ roleName: spec.roleName, email: spec.email, appUserId });
    console.log(`  ${spec.roleName} -> ${spec.email}`);
  }

  const dealsSubmitRoleName = `test_role_only_${slugOf(PERMISSIONS.dealsSubmit)}`;
  const dealsSubmitUser = created.find((row) => row.roleName === dealsSubmitRoleName);
  if (!dealsSubmitUser) {
    throw new Error(`Expected a ${dealsSubmitRoleName} row to have been created above.`);
  }

  // seed_onboarding_demo_data() never sets broker_external_id on the property it creates
  // (supabase/schema/0011_functions.sql), but deals_submit_insert's RLS check
  // (supabase/schema/0017_broker_commissions.sql) requires is_own_property(), which matches the
  // property's broker_external_id against this app_user's own crm_external_id — so both are set
  // here, by hand, to the same fixed value, or "New deal" stays visible while every insert 403s.
  psql(
    `select set_config('request.jwt.claims', ${sqlLiteral(JSON.stringify({ email: dealsSubmitUser.email }))}, true);
     select public.seed_onboarding_demo_data();`,
  );
  const [demoPropertyId] = psqlRows(
    `select id from public.properties
      where is_demo and demo_owner_user_id = ${sqlLiteral(dealsSubmitUser.appUserId)}
      order by created_at desc limit 1;`,
  );
  if (!demoPropertyId) {
    throw new Error(
      "seed_onboarding_demo_data() did not create a demo property for the deals.submit role.",
    );
  }
  psql(
    `update public.properties set broker_external_id = ${sqlLiteral(BROKER_EXTERNAL_ID)}
      where id = ${sqlLiteral(demoPropertyId)};
     update public.app_users set crm_external_id = ${sqlLiteral(BROKER_EXTERNAL_ID)}
      where id = ${sqlLiteral(dealsSubmitUser.appUserId)};`,
  );
  console.log(
    `  ${dealsSubmitRoleName}'s demo property (${demoPropertyId}) and app_user both carry ` +
      `broker_external_id/crm_external_id = ${BROKER_EXTERNAL_ID}, so is_own_property() actually passes.`,
  );

  console.log("\nDone. Local logins (password is the same for all of them):\n");
  for (const row of created) {
    console.log(`  ${row.email}  /  ${PASSWORD}   (${row.roleName})`);
  }
  console.log(
    "\nSee .dev/plans/features/local-permission-test-harness-tier-b-checklist.md for what to click through with each.",
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
