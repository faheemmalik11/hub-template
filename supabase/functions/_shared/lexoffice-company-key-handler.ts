import { corsHeaders, jsonResponse } from "./cors.ts";
import type { CompanyAccessCheck } from "./company-access.ts";
import { callerEmailFromAuthHeader } from "./payment-auth.ts";
import { requirePermission } from "./permission.ts";
import { asUuid, readJsonObject } from "./request-body.ts";
import { sealForChannel } from "./sealed.ts";
import { TABLE } from "./tables.ts";
import { failureResponse, HttpError, requireLiveFeature } from "./lexoffice-http.ts";
import {
  companyKeyChannel,
  friendlyLexofficeError,
  LEXOFFICE_KEY_NAME,
  probeLexofficeKey,
  storedCompanyKeyValue,
} from "./lexoffice-client.ts";

// deno-lint-ignore no-explicit-any
type Db = any;

export const COMPANY_KEYS_PERMISSION = "lexoffice.company_keys";
export const COMPANY_KEYS_FEATURE = "outgoing_invoices.lexoffice_tab";
const MIN_KEY_LENGTH = 8;
const MAX_KEY_LENGTH = 200;
const MAX_NOTE_LENGTH = 500;
const ACTIONS = ["save", "test", "remove", "update"] as const;
type Action = (typeof ACTIONS)[number];

export interface KeyHandlerDeps {
  db: Db;
  accessCheckFor: (req: Request) => CompanyAccessCheck;
  tenantKey?: () => string | undefined;
  probe?: (apiKey: string) => Promise<void>;
}

export function validApiKey(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length < MIN_KEY_LENGTH || trimmed.length > MAX_KEY_LENGTH) return null;
  return /^[\x21-\x7e]+$/.test(trimmed) ? trimmed : null;
}

function noteFrom(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") throw new HttpError(400, "The note must be text.");
  const trimmed = value.trim();
  if (trimmed.length > MAX_NOTE_LENGTH) {
    throw new HttpError(400, `The note must be at most ${MAX_NOTE_LENGTH} characters long.`);
  }
  return trimmed === "" ? null : trimmed;
}

function enabledFrom(value: unknown): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") throw new HttpError(400, "isEnabled must be true or false.");
  return value;
}

interface SettingsRow {
  company_id: string;
  is_enabled: boolean;
  note: string | null;
  key_saved_at: string | null;
}

async function loadSettings(db: Db, companyId: string): Promise<SettingsRow | null> {
  const { data, error } = await db
    .from(TABLE.lexofficeCompanySettings)
    .select("company_id, is_enabled, note, key_saved_at")
    .eq("company_id", companyId)
    .maybeSingle();
  if (error) throw error;
  return data as SettingsRow | null;
}

async function writeSettings(
  db: Db,
  companyId: string,
  patch: { is_enabled: boolean; note: string | null; key_saved_at: string | null },
  updatedBy: string,
): Promise<SettingsRow> {
  const { error } = await db.from(TABLE.lexofficeCompanySettings).upsert(
    {
      company_id: companyId,
      ...patch,
      updated_by: updatedBy,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "company_id" },
  );
  if (error) {
    if (error.code === "23503") throw new HttpError(404, "This company does not exist.");
    throw error;
  }
  return { company_id: companyId, ...patch };
}

function settingsResponse(row: SettingsRow) {
  return {
    ok: true,
    settings: {
      companyId: row.company_id,
      isEnabled: row.is_enabled,
      note: row.note,
      keySavedAt: row.key_saved_at,
    },
  };
}

async function hasStoredKey(db: Db, companyId: string): Promise<boolean> {
  const { data, error } = await db
    .from(TABLE.credentials)
    .select("name")
    .eq("channel_key", companyKeyChannel(companyId))
    .eq("name", LEXOFFICE_KEY_NAME)
    .maybeSingle();
  if (error) throw error;
  return data !== null;
}

export async function handleCompanyKey(req: Request, deps: KeyHandlerDeps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "method not allowed" }, 405);

  const { db } = deps;
  try {
    await requireLiveFeature(db, COMPANY_KEYS_FEATURE);
    const caller = await requirePermission(
      db,
      callerEmailFromAuthHeader(req),
      COMPANY_KEYS_PERMISSION,
    );
    const body = await readJsonObject(req);
    const action = ACTIONS.find((one) => one === body.action) as Action | undefined;
    if (!action) throw new HttpError(400, "action must be save, test, remove or update.");
    const companyId = asUuid(body.companyId);
    if (!companyId) throw new HttpError(400, "companyId must be a valid id.");
    if (!(await deps.accessCheckFor(req)(companyId))) {
      throw new HttpError(403, "You do not have access to this company.");
    }

    const note = noteFrom(body.note);
    const isEnabled = enabledFrom(body.isEnabled);
    const current = await loadSettings(db, companyId);
    const updatedBy = caller.email;

    if (action === "test") {
      const supplied = body.apiKey === undefined ? null : validApiKey(body.apiKey);
      if (body.apiKey !== undefined && !supplied) {
        throw new HttpError(400, "The key looks wrong. Copy it again from LexOffice.");
      }
      const apiKey = supplied ?? (await storedCompanyKeyValue(db, companyId));
      if (!apiKey) throw new HttpError(400, "No key is saved for this company yet.");
      try {
        await (deps.probe ?? ((key: string) => probeLexofficeKey(db, key)))(apiKey);
      } catch (error) {
        const raw = error instanceof Error ? error.message : String(error);
        const message = raw === "Lexoffice refused the API key"
          ? "LexOffice did not accept this key. Check that it is correct and still active."
          : friendlyLexofficeError(raw);
        return jsonResponse({ ok: false, message });
      }
      return jsonResponse({ ok: true, message: "LexOffice accepted this key." });
    }

    if (action === "save") {
      const apiKey = validApiKey(body.apiKey);
      if (!apiKey) {
        throw new HttpError(
          400,
          `The key must be ${MIN_KEY_LENGTH} to ${MAX_KEY_LENGTH} characters long, with no spaces.`,
        );
      }
      const tenantKey = (deps.tenantKey ?? (() => Deno.env.get("TENANT_SECRET_KEY")))();
      if (!tenantKey) throw new Error("TENANT_SECRET_KEY is not set as a secret of this function");
      const channelKey = companyKeyChannel(companyId);
      const value = await sealForChannel(apiKey, tenantKey, channelKey, LEXOFFICE_KEY_NAME);
      const { error } = await db.from(TABLE.credentials).upsert(
        {
          channel_key: channelKey,
          name: LEXOFFICE_KEY_NAME,
          value,
          updated_at: new Date().toISOString(),
          updated_by: updatedBy,
        },
        { onConflict: "channel_key,name" },
      );
      if (error) throw error;
      const saved = await writeSettings(db, companyId, {
        is_enabled: isEnabled ?? current?.is_enabled ?? false,
        note: note === undefined ? current?.note ?? null : note,
        key_saved_at: new Date().toISOString(),
      }, updatedBy);
      return jsonResponse(settingsResponse(saved));
    }

    if (action === "remove") {
      const { error } = await db
        .from(TABLE.credentials)
        .delete()
        .eq("channel_key", companyKeyChannel(companyId))
        .eq("name", LEXOFFICE_KEY_NAME);
      if (error) throw error;
      const saved = await writeSettings(db, companyId, {
        is_enabled: false,
        note: note === undefined ? current?.note ?? null : note,
        key_saved_at: null,
      }, updatedBy);
      return jsonResponse(settingsResponse(saved));
    }

    if (isEnabled === undefined && note === undefined) {
      throw new HttpError(400, "Send isEnabled, note or both.");
    }
    if (isEnabled === true && !(await hasStoredKey(db, companyId))) {
      throw new HttpError(400, "Save a key for this company before switching it on.");
    }
    const saved = await writeSettings(db, companyId, {
      is_enabled: isEnabled ?? current?.is_enabled ?? false,
      note: note === undefined ? current?.note ?? null : note,
      key_saved_at: current?.key_saved_at ?? null,
    }, updatedBy);
    return jsonResponse(settingsResponse(saved));
  } catch (error) {
    return failureResponse("lexoffice-company-key", error);
  }
}
