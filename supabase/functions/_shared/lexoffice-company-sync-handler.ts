import { corsHeaders, jsonResponse } from "./cors.ts";
import type { CompanyAccessCheck } from "./company-access.ts";
import { callerEmailFromAuthHeader, isServiceRoleRequest } from "./payment-auth.ts";
import { requirePermission } from "./permission.ts";
import { asUuid, readJsonObject } from "./request-body.ts";
import { failureResponse, HttpError, requireLiveFeature } from "./lexoffice-http.ts";
import {
  companyIdsWithEnabledKey,
  type CompanySyncResult,
  runCompanySync,
  type SyncReader,
  type SyncTrigger,
} from "./lexoffice-company-sync.ts";

// deno-lint-ignore no-explicit-any
type Db = any;

export const SYNC_PERMISSION = "lexoffice.sync";
export const SYNC_FEATURE = "outgoing_invoices.lexoffice_tab";
export const SYNC_SECRET_NAME = "lexoffice_sync_secret";
export const RUN_BUDGET_MS = 110_000;

export interface SyncHandlerDeps {
  db: Db;
  accessCheckFor: (req: Request) => CompanyAccessCheck;
  readerFor?: (apiKey: string) => SyncReader;
  budgetMs?: number;
  clock?: () => number;
}

async function isCronRequest(req: Request, db: Db): Promise<boolean> {
  const supplied = req.headers.get("x-sync-secret");
  if (!supplied || !isServiceRoleRequest(req)) return false;
  const { data, error } = await db.rpc("lexoffice_sync_secret_matches", { p_secret: supplied });
  return !error && data === true;
}

export async function handleCompanySync(req: Request, deps: SyncHandlerDeps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "method not allowed" }, 405);

  const { db } = deps;
  try {
    const body = await readJsonObject(req);
    const requestedCompanyId = body.companyId === undefined || body.companyId === null
      ? null
      : asUuid(body.companyId);
    if (body.companyId !== undefined && body.companyId !== null && !requestedCompanyId) {
      throw new HttpError(400, "companyId must be a valid id");
    }

    const triggeredBy: SyncTrigger = (await isCronRequest(req, db)) ? "cron" : "user";
    const mayAccess = deps.accessCheckFor(req);
    if (triggeredBy === "user") {
      await requireLiveFeature(db, SYNC_FEATURE);
      await requirePermission(db, callerEmailFromAuthHeader(req), SYNC_PERMISSION);
      if (requestedCompanyId && !(await mayAccess(requestedCompanyId))) {
        throw new HttpError(403, "You do not have access to this company.");
      }
    }

    let companyIds: string[];
    if (requestedCompanyId) {
      companyIds = [requestedCompanyId];
    } else {
      companyIds = await companyIdsWithEnabledKey(db);
      if (triggeredBy === "user") {
        const allowed: string[] = [];
        for (const id of companyIds) if (await mayAccess(id)) allowed.push(id);
        companyIds = allowed;
      }
    }

    const clock = deps.clock ?? Date.now;
    const deadlineAt = clock() + (deps.budgetMs ?? RUN_BUDGET_MS);
    const results: CompanySyncResult[] = [];
    for (const companyId of companyIds) {
      results.push(
        await runCompanySync(db, companyId, triggeredBy, deadlineAt, deps.readerFor, clock),
      );
    }
    return jsonResponse({ results });
  } catch (error) {
    return failureResponse("lexoffice-company-sync", error);
  }
}
