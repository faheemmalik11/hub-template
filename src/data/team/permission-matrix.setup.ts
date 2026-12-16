import { execFileSync } from "node:child_process";

// Primitives for the local-only permission-matrix test harness (see
// .dev/plans/features/local-permission-test-harness.md, section 3.2). Every query and mutation
// here goes straight through `psql`, the same technique the local-database skill documents, never
// through the app's own Supabase client (there is no app session to impersonate with that path).

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);

export function assertLocalDatabaseUrl(connectionString: string): void {
  let host: string;
  try {
    host = new URL(connectionString).hostname.toLowerCase();
  } catch {
    throw new Error(
      `permission-matrix.setup: could not parse "${connectionString}" as a database connection URL.`,
    );
  }
  if (host.endsWith("supabase.co") || !LOCAL_HOSTS.has(host)) {
    throw new Error(
      `permission-matrix.setup: refusing to run against non-local host "${host}". This harness ` +
        "only ever runs against a local Supabase stack (127.0.0.1 or localhost).",
    );
  }
}

function sqlLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function execSql(connectionString: string, sql: string): string {
  assertLocalDatabaseUrl(connectionString);
  return execFileSync(
    "psql",
    [connectionString, "-v", "ON_ERROR_STOP=1", "-t", "-A", "-q", "-c", sql],
    { encoding: "utf8" },
  );
}

function execRows(connectionString: string, sql: string): string[] {
  return execSql(connectionString, sql)
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function execJsonRows<T>(connectionString: string, selectSql: string): T[] {
  const wrapped = `select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)::text from (${selectSql}) t`;
  const out = execSql(connectionString, wrapped).trim();
  return out ? (JSON.parse(out) as T[]) : [];
}

export interface PermissionRow {
  key: string;
  kind: string;
  parent_key: string | null;
  default_enabled: boolean;
  locked: boolean;
}

export interface FeatureRequirementRow {
  feature_key: string;
  requires_key: string;
}

export function fetchPermissions(connectionString: string): PermissionRow[] {
  return execJsonRows<PermissionRow>(
    connectionString,
    "select key, kind, parent_key, default_enabled, locked from public.permissions order by key",
  );
}

export function fetchFeatureRequirements(connectionString: string): FeatureRequirementRow[] {
  return execJsonRows<FeatureRequirementRow>(
    connectionString,
    "select feature_key, requires_key from public.feature_requirements",
  );
}

/** Current `feature_settings` overrides, scoped to `keys` when given, otherwise the whole table. */
export function fetchFeatureSettings(
  connectionString: string,
  keys?: string[],
): Map<string, boolean> {
  const where =
    keys && keys.length > 0
      ? `where feature_key = any(array[${keys.map(sqlLiteral).join(", ")}])`
      : "";
  const rows = execJsonRows<{ feature_key: string; enabled: boolean }>(
    connectionString,
    `select feature_key, enabled from public.feature_settings ${where}`,
  );
  return new Map(rows.map((r) => [r.feature_key, r.enabled]));
}

/** Upserts every key in `overrides` to the given enabled value, in one round trip. */
export function setFeatureSettings(
  connectionString: string,
  overrides: Map<string, boolean>,
): void {
  if (overrides.size === 0) return;
  const values = [...overrides.entries()]
    .map(([key, enabled]) => `(${sqlLiteral(key)}, ${enabled ? "true" : "false"})`)
    .join(", ");
  execSql(
    connectionString,
    `insert into public.feature_settings (feature_key, enabled) values ${values}
     on conflict (feature_key) do update set enabled = excluded.enabled, updated_at = now()`,
  );
}

/**
 * Restores `feature_settings` to a prior snapshot (as returned by `fetchFeatureSettings`) for
 * exactly `keys` — a key absent from `original` had no override row and is deleted back to that
 * state; a key present in `original` is written back to its original value.
 */
export function restoreFeatureSettings(
  connectionString: string,
  keys: string[],
  original: Map<string, boolean>,
): void {
  if (keys.length === 0) return;
  const toRestore = new Map<string, boolean>();
  const toDelete: string[] = [];
  for (const key of keys) {
    if (original.has(key)) {
      toRestore.set(key, original.get(key)!);
    } else {
      toDelete.push(key);
    }
  }
  setFeatureSettings(connectionString, toRestore);
  if (toDelete.length > 0) {
    execSql(
      connectionString,
      `delete from public.feature_settings where feature_key = any(array[${toDelete.map(sqlLiteral).join(", ")}])`,
    );
  }
}

export interface SyntheticRoleUser {
  roleId: string;
  userId: string;
  email: string;
}

/**
 * Creates a role and a single app_users row bound to it, with `grantedKeys` granted in
 * `role_permissions`, all in one unclaimed round trip (no `request.jwt.claims` set, so
 * `guard_role_permission_grants()` sees no acting app user and does not refuse the grant).
 */
export function createSyntheticRoleAndUser(
  connectionString: string,
  roleId: string,
  userId: string,
  namePrefix: string,
  grantedKeys: string[],
): SyntheticRoleUser {
  const email = `${namePrefix}-${userId}@permission-matrix.local`;
  const statements = [
    `insert into public.roles (id, name, label, assignable, administers, protected)
     values (${sqlLiteral(roleId)}, ${sqlLiteral(`${namePrefix}_${roleId}`)}, ${sqlLiteral(namePrefix)}, true, false, false)`,
    `insert into public.app_users (id, email, name, role_id, is_active)
     values (${sqlLiteral(userId)}, ${sqlLiteral(email)}, ${sqlLiteral(namePrefix)}, ${sqlLiteral(roleId)}, true)`,
  ];
  if (grantedKeys.length > 0) {
    const values = grantedKeys
      .map((key) => `(${sqlLiteral(roleId)}, ${sqlLiteral(key)})`)
      .join(", ");
    statements.push(
      `insert into public.role_permissions (role_id, permission_key) values ${values}`,
    );
  }
  execSql(connectionString, statements.join(";\n") + ";");
  return { roleId, userId, email };
}

/** Deletes the synthetic user first, then the role — app_users.role_id has no ON DELETE cascade. */
export function deleteSyntheticRoleAndUser(
  connectionString: string,
  roleId: string,
  userId: string,
): void {
  execSql(
    connectionString,
    `delete from public.app_users where id = ${sqlLiteral(userId)};\n` +
      `delete from public.roles where id = ${sqlLiteral(roleId)};`,
  );
}

/**
 * Runs `selectSql` impersonating `email`, by setting `request.jwt.claims` inside a `DO` block and
 * the real query in the very same `-c` batch — one simple-query message, so the `set_config(...,
 * true)` stays in effect for the whole implicit transaction that batch runs in. Splitting this
 * across two separate psql invocations would lose the setting before the query runs.
 */
export function queryAsUser(connectionString: string, email: string, selectSql: string): string[] {
  const claims = sqlLiteral(JSON.stringify({ email }));
  const batch =
    `do $$ begin perform set_config('request.jwt.claims', ${claims}, true); end $$;\n` + selectSql;
  return execRows(connectionString, batch);
}

/**
 * Faithful re-implementation of `live_features()`'s two-phase resolution (parent_key containment,
 * then the feature_requirements fixpoint) so a test has an independent oracle to check the real
 * SQL function against, rather than asking the database to grade its own homework.
 */
export function resolveLiveFeatures(
  permissions: PermissionRow[],
  featureSettings: Map<string, boolean>,
  requirements: FeatureRequirementRow[],
): Set<string> {
  const byKey = new Map(permissions.map((p) => [p.key, p]));
  const onHere = new Map<string, boolean>(
    permissions.map((p) => [
      p.key,
      featureSettings.has(p.key) ? featureSettings.get(p.key)! : p.default_enabled,
    ]),
  );

  const containedCache = new Map<string, boolean>();
  function isContained(key: string, seen: Set<string>): boolean {
    const cached = containedCache.get(key);
    if (cached !== undefined) return cached;
    if (seen.has(key)) {
      throw new Error(`permission-matrix.setup: cycle detected in parent_key chain at "${key}"`);
    }
    seen.add(key);
    const row = byKey.get(key);
    const here = onHere.get(key) ?? false;
    const result = !row
      ? false
      : row.parent_key === null
        ? here
        : here && isContained(row.parent_key, seen);
    containedCache.set(key, result);
    return result;
  }

  const live = new Set(permissions.filter((p) => isContained(p.key, new Set())).map((p) => p.key));

  const requirementsByFeature = new Map<string, string[]>();
  for (const r of requirements) {
    const list = requirementsByFeature.get(r.feature_key) ?? [];
    list.push(r.requires_key);
    requirementsByFeature.set(r.feature_key, list);
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const key of [...live]) {
      const requires = requirementsByFeature.get(key) ?? [];
      if (requires.some((r) => !live.has(r))) {
        live.delete(key);
        changed = true;
      }
    }
  }

  return live;
}

/**
 * Every ancestor (via `parent_key`) and every transitive `feature_requirements` dependency of
 * `key`, plus `key` itself — the full set of keys that must be switched on for `key` to end up
 * live.
 */
export function entitlementClosure(
  key: string,
  permissions: PermissionRow[],
  requirements: FeatureRequirementRow[],
): Set<string> {
  const byKey = new Map(permissions.map((p) => [p.key, p]));
  const requirementsByFeature = new Map<string, string[]>();
  for (const r of requirements) {
    const list = requirementsByFeature.get(r.feature_key) ?? [];
    list.push(r.requires_key);
    requirementsByFeature.set(r.feature_key, list);
  }

  const closure = new Set<string>();
  const queue = [key];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (closure.has(current)) continue;
    closure.add(current);
    const row = byKey.get(current);
    if (row?.parent_key) queue.push(row.parent_key);
    for (const required of requirementsByFeature.get(current) ?? []) queue.push(required);
  }
  return closure;
}
