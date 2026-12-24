import { createClient } from "npm:@supabase/supabase-js@2";
import { openSealed, sealForChannel } from "../../supabase/functions/_shared/sealed.ts";

const KEY_NAME = "LEXOFFICE_API_KEY";
const SOURCE_TABLE = "lexoffice_config";
const SETTINGS_TABLE = "lexoffice_company_settings";
const CREDENTIALS_TABLE = "credentials";
const UPDATED_BY = "key-import";

const args = new Set(Deno.args);
const apply = args.has("--apply");
const overwrite = args.has("--overwrite");
const allowRemote = args.has("--allow-remote");

const url = Deno.env.get("SUPABASE_URL");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const tenantKey = Deno.env.get("TENANT_SECRET_KEY");

if (!url || !serviceKey || !tenantKey) {
  console.error("Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and TENANT_SECRET_KEY first.");
  Deno.exit(2);
}

const host = new URL(url).hostname;
const isLocal = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
if (!isLocal && !allowRemote) {
  console.error(`${host} is not a local address. Add --allow-remote only when you mean to use it.`);
  Deno.exit(2);
}

const db = createClient(url, serviceKey, { auth: { persistSession: false } });

function channelFor(companyId: string): string {
  return `company:${companyId}`;
}

const { data: sources, error: sourceError } = await db
  .from(SOURCE_TABLE)
  .select("company_id, api_key, is_enabled, note");
if (sourceError) throw sourceError;

const { data: existing, error: existingError } = await db
  .from(CREDENTIALS_TABLE)
  .select("channel_key")
  .eq("name", KEY_NAME)
  .like("channel_key", "company:%");
if (existingError) throw existingError;
const alreadyStored = new Set((existing ?? []).map((row) => row.channel_key as string));

const { data: companies, error: companyError } = await db.from("companies").select("id, code");
if (companyError) throw companyError;
const codeById = new Map((companies ?? []).map((row) => [row.id as string, row.code as string]));

console.log(apply ? "APPLY" : "DRY RUN (nothing is written)", `on ${host}`);

let imported = 0;
let skipped = 0;
let failed = 0;

for (const source of sources ?? []) {
  const companyId = source.company_id as string | null;
  const apiKey = typeof source.api_key === "string" ? source.api_key.trim() : "";
  const label = (companyId && codeById.get(companyId)) || companyId || "(no company)";

  if (!companyId || !codeById.has(companyId)) {
    console.log(`skip   ${label}: the company does not exist`);
    skipped++;
    continue;
  }
  if (apiKey.length < 20 || /\s/.test(apiKey)) {
    console.log(`skip   ${label}: the stored key is empty or malformed`);
    skipped++;
    continue;
  }
  if (alreadyStored.has(channelFor(companyId)) && !overwrite) {
    console.log(`skip   ${label}: a sealed key already exists (use --overwrite to replace it)`);
    skipped++;
    continue;
  }
  if (!apply) {
    console.log(`would  ${label}: import, ${source.is_enabled ? "switched on" : "switched off"}`);
    imported++;
    continue;
  }

  try {
    const channelKey = channelFor(companyId);
    const sealed = await sealForChannel(apiKey, tenantKey, channelKey, KEY_NAME);
    const opened = await openSealed(sealed, tenantKey, channelKey, KEY_NAME);
    if (opened !== apiKey) throw new Error("the sealed value did not open to the same key");

    const now = new Date().toISOString();
    const { error: credentialError } = await db.from(CREDENTIALS_TABLE).upsert(
      {
        channel_key: channelKey,
        name: KEY_NAME,
        value: sealed,
        updated_at: now,
        updated_by: UPDATED_BY,
      },
      { onConflict: "channel_key,name" },
    );
    if (credentialError) throw credentialError;

    const { error: settingsError } = await db.from(SETTINGS_TABLE).upsert(
      {
        company_id: companyId,
        is_enabled: source.is_enabled === true,
        note: source.note ?? null,
        key_saved_at: now,
        updated_by: UPDATED_BY,
        updated_at: now,
      },
      { onConflict: "company_id" },
    );
    if (settingsError) throw settingsError;

    console.log(
      `done   ${label}: sealed and stored, ${source.is_enabled ? "switched on" : "switched off"}`,
    );
    imported++;
  } catch (error) {
    console.log(`FAILED ${label}: ${error instanceof Error ? error.message : "unknown error"}`);
    failed++;
  }
}

console.log(
  `${apply ? "imported" : "would import"} ${imported}, skipped ${skipped}, failed ${failed}`,
);
if (apply)
  console.log(
    `The old plain keys in ${SOURCE_TABLE} are untouched. Remove them yourself once the import is checked.`,
  );
if (failed > 0) Deno.exit(1);
