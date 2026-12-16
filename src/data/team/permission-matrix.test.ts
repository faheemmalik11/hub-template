import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";

import {
  createSyntheticRoleAndUser,
  deleteSyntheticRoleAndUser,
  entitlementClosure,
  fetchFeatureRequirements,
  fetchFeatureSettings,
  fetchPermissions,
  queryAsUser,
  resolveLiveFeatures,
  restoreFeatureSettings,
  setFeatureSettings,
  type FeatureRequirementRow,
  type PermissionRow,
} from "./permission-matrix.setup.ts";

// A1 (entitlement sweep) + A2 (role-grant sweep), per
// .dev/plans/features/local-permission-test-harness.md section 3.2. Needs a local Supabase stack
// — see the local-database skill for how to bring one up and `TEST_DATABASE_URL` below for how to
// point this suite at it. Skips cleanly with no DB running, so `npm run test` never fails on a
// machine with no local stack up.

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

const CURRENT_PERMISSIONS_SQL = "select * from public.current_permissions();";

function assertSetsEqual(actual: Set<string>, expected: Set<string>, label: string): void {
  const missing = [...expected].filter((key) => !actual.has(key)).sort();
  const extra = [...actual].filter((key) => !expected.has(key)).sort();
  assert.ok(
    missing.length === 0 && extra.length === 0,
    `${label}: current_permissions() disagreed with the expected live set` +
      ` — missing: [${missing.join(", ")}], extra: [${extra.join(", ")}]`,
  );
}

describe(
  "permission matrix (A1 entitlement sweep, A2 role-grant sweep)",
  {
    skip: TEST_DATABASE_URL
      ? false
      : "TEST_DATABASE_URL is not set — no local stack to test against",
  },
  () => {
    const db = TEST_DATABASE_URL as string;
    let permissions: PermissionRow[] = [];
    let requirements: FeatureRequirementRow[] = [];
    let allKeys: string[] = [];

    before(() => {
      permissions = fetchPermissions(db);
      requirements = fetchFeatureRequirements(db);
      allKeys = permissions.map((p) => p.key);
      assert.ok(
        allKeys.length > 0,
        "public.permissions has no rows — is the catalogue applied to this stack?",
      );
    });

    it("A1 — entitlement sweep: one role holds every permission while feature_settings varies", () => {
      const roleId = randomUUID();
      const userId = randomUUID();
      const { email } = createSyntheticRoleAndUser(db, roleId, userId, "pm_a1", allKeys);

      try {
        for (const permission of permissions) {
          const key = permission.key;

          const closureKeys = [...entitlementClosure(key, permissions, requirements)];
          const originalEnable = fetchFeatureSettings(db, closureKeys);
          try {
            setFeatureSettings(db, new Map(closureKeys.map((k) => [k, true])));
            const liveState = fetchFeatureSettings(db);
            const expected = resolveLiveFeatures(permissions, liveState, requirements);
            assert.ok(
              expected.has(key),
              `A1 entitlement sweep: enabling "${key}"'s full closure did not resolve "${key}" as ` +
                "live — entitlementClosure()/resolveLiveFeatures() disagree about what that key needs",
            );
            const actual = new Set(queryAsUser(db, email, CURRENT_PERMISSIONS_SQL));
            assertSetsEqual(actual, expected, `A1 entitlement sweep (enable "${key}")`);
          } finally {
            restoreFeatureSettings(db, closureKeys, originalEnable);
          }

          if (permission.locked) continue;

          const originalDisable = fetchFeatureSettings(db, [key]);
          try {
            setFeatureSettings(db, new Map([[key, false]]));
            const liveState = fetchFeatureSettings(db);
            const expected = resolveLiveFeatures(permissions, liveState, requirements);
            assert.ok(
              !expected.has(key),
              `A1 entitlement sweep: disabling "${key}" still resolved it as live in the oracle`,
            );
            const actual = new Set(queryAsUser(db, email, CURRENT_PERMISSIONS_SQL));
            assertSetsEqual(actual, expected, `A1 entitlement sweep (disable "${key}")`);
          } finally {
            restoreFeatureSettings(db, [key], originalDisable);
          }
        }
      } finally {
        deleteSyntheticRoleAndUser(db, roleId, userId);
      }
    });

    it("A2 — role-grant sweep: feature_settings is maxed out while role grants vary", () => {
      const originalSettings = fetchFeatureSettings(db);
      setFeatureSettings(db, new Map(allKeys.map((key) => [key, true])));

      try {
        for (const key of allKeys) {
          const isolatedRoleId = randomUUID();
          const isolatedUserId = randomUUID();
          const isolated = createSyntheticRoleAndUser(
            db,
            isolatedRoleId,
            isolatedUserId,
            "pm_a2_only",
            [key],
          );
          try {
            const actual = new Set(queryAsUser(db, isolated.email, CURRENT_PERMISSIONS_SQL));
            assertSetsEqual(actual, new Set([key]), `A2 role-grant sweep (isolated "${key}")`);
          } finally {
            deleteSyntheticRoleAndUser(db, isolatedRoleId, isolatedUserId);
          }

          const otherKeys = allKeys.filter((candidate) => candidate !== key);
          const allButRoleId = randomUUID();
          const allButUserId = randomUUID();
          const allBut = createSyntheticRoleAndUser(
            db,
            allButRoleId,
            allButUserId,
            "pm_a2_allbut",
            otherKeys,
          );
          try {
            const actual = new Set(queryAsUser(db, allBut.email, CURRENT_PERMISSIONS_SQL));
            assertSetsEqual(actual, new Set(otherKeys), `A2 role-grant sweep (all-but "${key}")`);
          } finally {
            deleteSyntheticRoleAndUser(db, allButRoleId, allButUserId);
          }
        }
      } finally {
        restoreFeatureSettings(db, allKeys, originalSettings);
      }
    });
  },
);
