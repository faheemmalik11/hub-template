import { serviceClient } from "../_shared/supabase.ts";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { asUuid, readJsonObject } from "../_shared/request-body.ts";
import { callerEmailFromAuthHeader, isServiceRoleRequest } from "../_shared/payment-auth.ts";
import { requirePermission } from "../_shared/permission.ts";
import { TABLE } from "../_shared/tables.ts";
import { featureIsLive, staleClaimFilter } from "../_shared/lexoffice-client.ts";
import {
  ensureFolderPath,
  getGraphAccessToken,
  parseBinding,
  uploadFileCountingUp,
  withGraphRetry,
} from "../_shared/graph-client.ts";

// deno-lint-ignore no-explicit-any
type Db = any;

const PERMISSION = "outgoing_invoices.sharepoint_filing";
const DOWNLOAD_ATTEMPTS = 3;
const DOWNLOAD_RETRY_DELAY_MS = 1_000;

function log(outgoingInvoiceId: string, message: string): void {
  console.log(`outgoing-invoice-filing[${outgoingInvoiceId}]: ${message}`);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface ClaimedFile {
  id: string;
  storage_bucket: string;
  storage_path: string;
}

interface LoadedInvoice {
  id: string;
  invoice_number: string | null;
  company_id: string;
  kind: string | null;
  invoice_date: string | null;
}

async function loadInvoice(db: Db, id: string): Promise<LoadedInvoice | null> {
  const { data, error } = await db
    .from(TABLE.outgoingInvoices)
    .select("id, invoice_number, company_id, kind, invoice_date")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Mirrors book-keeping's own direction classification (german_invoice/pack.py's
// issuer_is_one_of_ours -> "ausgang"): a document this tenant itself issued. Every outgoing
// invoice kind qualifies except a referral credit note, which Fabian's own spec names as the one
// exception -- it is Hub-created but represents money owed OUT to the referrer, so it is filed as
// "eingang" (an expense) despite its source. Not yet reachable live (credit notes are still off),
// written now so the one real exception never has to be remembered later.
function directionFor(kind: string | null): "ausgang" | "eingang" {
  return kind === "referral_credit" ? "eingang" : "ausgang";
}

// Reads the SAME config book-keeping's own channel_root_by_direction_year_and_month reads
// (tenant_settings.config.storage.filing_target_settings.direction_folders) -- one source for
// both sides of the pipeline, never a second copy of the real folder names invented here. Nested
// under "storage" because that is where book-keeping's own tenant_config dataclass puts every
// filing-related setting (filing_targets, names_tried_on_a_clash are its siblings there too) --
// confirmed against the live row, not assumed from the key's own name.
async function loadDirectionFolders(db: Db): Promise<Record<string, string> | null> {
  const { data, error } = await db.from(TABLE.tenantSettings).select("config").maybeSingle();
  if (error) throw error;
  const config = (data as { config: Record<string, unknown> } | null)?.config;
  const storage = config?.storage as Record<string, unknown> | undefined;
  const filingTargetSettings = storage?.filing_target_settings as
    | Record<string, unknown>
    | undefined;
  const directionFolders = filingTargetSettings?.direction_folders as
    | Record<string, string>
    | undefined;
  return directionFolders ?? null;
}

// "2026-12-05" -> ["2026", "12_2026"], matching book-keeping's own channel_root_by_direction_
// year_and_month layout exactly. No date known means no year/month segments at all -- filing one
// level higher (direction only) rather than guessing a date, same as book-keeping's own _month_of.
function monthSegments(invoiceDate: string | null): string[] {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(invoiceDate ?? "");
  if (!match) return [];
  const [, year, month] = match;
  return [year, `${month}_${year}`];
}

async function loadFilingBinding(db: Db, companyId: string): Promise<string | null> {
  const { data, error } = await db
    .from(TABLE.companies)
    .select("outgoing_invoice_filing_binding")
    .eq("id", companyId)
    .maybeSingle();
  if (error) throw error;
  return (
    (data as { outgoing_invoice_filing_binding: string | null } | null)
      ?.outgoing_invoice_filing_binding ?? null
  );
}

// Not eligible when the row has no file yet (filing asked for before the Lexware PDF landed),
// is already filed (`external_id` set), or another invocation is filing it right now.
async function claimFile(db: Db, outgoingInvoiceId: string): Promise<ClaimedFile | null> {
  const { data, error } = await staleClaimFilter(
    db
      .from(TABLE.outgoingInvoiceFiles)
      .update({ filing_requested_at: new Date().toISOString() })
      .eq("outgoing_invoice_id", outgoingInvoiceId)
      .is("external_id", null),
    "filing_requested_at",
  )
    .select("id, storage_bucket, storage_path")
    .maybeSingle();
  if (error) throw new Error(`claim failed: ${error.message}`);
  return data;
}

async function releaseClaim(db: Db, fileId: string, errorMessage: string): Promise<void> {
  await db
    .from(TABLE.outgoingInvoiceFiles)
    .update({ filing_requested_at: null, filing_error: errorMessage })
    .eq("id", fileId);
}

async function recordFiled(
  db: Db,
  fileId: string,
  item: { id: string; webUrl: string },
): Promise<void> {
  const { error } = await db
    .from(TABLE.outgoingInvoiceFiles)
    .update({
      external_id: item.id,
      web_url: item.webUrl,
      filing_requested_at: null,
      filing_error: null,
    })
    .eq("id", fileId);
  if (error) throw new Error(`could not record the filed copy: ${error.message}`);
}

// Graph (and SharePoint underneath it) refuses these characters in a filename; an invoice number
// free-typed at Lexware could otherwise produce an upload Graph itself would reject.
function filingFilename(invoiceNumber: string | null, fallbackId: string): string {
  const base = (invoiceNumber ?? fallbackId).replace(/["*:<>?/\\|]/g, "-").replace(/[. ]+$/, "");
  return `${base || fallbackId}.pdf`;
}

// A storage read failing is almost never the document's fault either — same reasoning as the Graph
// retry, just against Supabase's own storage instead of Microsoft's.
async function downloadWithRetry(db: Db, bucket: string, path: string): Promise<Uint8Array> {
  let lastMessage = "no file";
  for (let attempt = 0; attempt < DOWNLOAD_ATTEMPTS; attempt++) {
    const { data: blob, error } = await db.storage.from(bucket).download(path);
    if (!error && blob) return new Uint8Array(await blob.arrayBuffer());
    lastMessage = error?.message ?? "no file";
    if (attempt < DOWNLOAD_ATTEMPTS - 1) {
      await sleep(DOWNLOAD_RETRY_DELAY_MS * 2 ** attempt);
    }
  }
  throw new Error(`could not read the invoice PDF after ${DOWNLOAD_ATTEMPTS} attempts: ${lastMessage}`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "method not allowed" }, 405);

  const db: Db = serviceClient();
  let claimedFileId: string | null = null;
  let outgoingInvoiceId = "unknown";

  try {
    if (!(await featureIsLive(db, PERMISSION))) {
      return jsonResponse({ skipped: "feature not live" });
    }
    if (!isServiceRoleRequest(req)) {
      await requirePermission(db, callerEmailFromAuthHeader(req), PERMISSION);
    }

    const body = await readJsonObject(req);
    const validInvoiceId = asUuid(body.outgoing_invoice_id);
    if (!validInvoiceId) {
      return jsonResponse({ error: "outgoing_invoice_id must be a valid id" }, 400);
    }
    outgoingInvoiceId = validInvoiceId;

    const invoice = await loadInvoice(db, outgoingInvoiceId);
    if (!invoice) return jsonResponse({ error: "outgoing invoice not found" }, 404);

    const binding = await loadFilingBinding(db, invoice.company_id);
    if (!binding) {
      log(outgoingInvoiceId, "skipped — no filing destination configured for this company");
      return jsonResponse({ skipped: "no filing destination configured for this company" });
    }

    const claimed = await claimFile(db, outgoingInvoiceId);
    if (!claimed) {
      log(outgoingInvoiceId, "skipped — no file yet, already filed, or being filed right now");
      return jsonResponse({
        skipped: "not eligible — no file yet, already filed, or being filed right now",
      });
    }
    claimedFileId = claimed.id;
    log(outgoingInvoiceId, "claimed, downloading the invoice PDF");

    // Computed only after the claim, like everything else below: a misconfigured
    // direction_folders setting is a real failure, not a skip, and must surface as filing_error
    // the same way a Graph or storage failure would — not disappear silently because nothing was
    // claimed yet to attach the error to.
    const directionFolders = await loadDirectionFolders(db);
    if (!directionFolders) {
      throw new Error(
        "no direction folder names are configured (tenant_settings.config.storage.filing_target_settings.direction_folders)",
      );
    }
    const direction = directionFor(invoice.kind);
    const directionFolderName = directionFolders[direction];
    if (!directionFolderName) {
      throw new Error(`no folder name configured for the "${direction}" direction`);
    }
    const segments = [directionFolderName, ...monthSegments(invoice.invoice_date)];

    const bytes = await downloadWithRetry(db, claimed.storage_bucket, claimed.storage_path);
    const filename = filingFilename(invoice.invoice_number, invoice.id);
    const { driveId, itemId: rootItemId } = parseBinding(binding);

    const item = await withGraphRetry(async () => {
      const token = await getGraphAccessToken(db);
      const folderItemId = await ensureFolderPath(token, driveId, rootItemId, segments);
      return await uploadFileCountingUp(token, driveId, folderItemId, filename, bytes);
    });

    await recordFiled(db, claimed.id, item);
    log(outgoingInvoiceId, `filed as ${item.filedAs}`);
    return jsonResponse({ outgoingInvoiceId, filed: true, webUrl: item.webUrl });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const forbidden = /permission|not active|caller identity/i.test(message);
    if (claimedFileId) await releaseClaim(db, claimedFileId, message);
    if (!forbidden) console.error(`outgoing-invoice-filing[${outgoingInvoiceId}] failed:`, message);
    return jsonResponse({ error: message }, forbidden ? 403 : 502);
  }
});
