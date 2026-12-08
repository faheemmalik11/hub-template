import { serviceClient } from "../_shared/supabase.ts";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { callerEmailFromAuthHeader } from "../_shared/payment-auth.ts";
import { requirePermission } from "../_shared/permission.ts";
import { TABLE } from "../_shared/tables.ts";
import { featureIsLive, staleClaimFilter } from "../_shared/lexoffice-client.ts";
import {
  findDriveItemByName,
  getGraphAccessToken,
  NameTaken,
  uploadFileToDrive,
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

async function loadInvoice(
  db: Db,
  id: string,
): Promise<{ id: string; invoice_number: string | null; company_id: string } | null> {
  const { data, error } = await db
    .from(TABLE.outgoingInvoices)
    .select("id, invoice_number, company_id")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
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
    const callerEmail = callerEmailFromAuthHeader(req);
    if (callerEmail) {
      await requirePermission(db, callerEmail, PERMISSION);
    }

    const body = await req.json().catch(() => ({}));
    outgoingInvoiceId = (body.outgoing_invoice_id as string | undefined) ?? "unknown";
    if (outgoingInvoiceId === "unknown") {
      return jsonResponse({ error: "outgoing_invoice_id is required" }, 400);
    }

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

    const bytes = await downloadWithRetry(db, claimed.storage_bucket, claimed.storage_path);
    const filename = filingFilename(invoice.invoice_number, invoice.id);

    const item = await withGraphRetry(async () => {
      const token = await getGraphAccessToken(db);
      try {
        return await uploadFileToDrive(token, binding, filename, bytes);
      } catch (error) {
        if (!(error instanceof NameTaken)) throw error;
        log(outgoingInvoiceId, `${filename} already exists — checking whether it is this invoice's own prior attempt`);
        const existing = await findDriveItemByName(token, binding, filename);
        if (!existing) throw error;
        return existing;
      }
    });

    await recordFiled(db, claimed.id, item);
    log(outgoingInvoiceId, `filed as ${filename}`);
    return jsonResponse({ outgoingInvoiceId, filed: true, webUrl: item.webUrl });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const forbidden = /permission|not active|caller identity/i.test(message);
    if (claimedFileId) await releaseClaim(db, claimedFileId, message);
    if (!forbidden) console.error(`outgoing-invoice-filing[${outgoingInvoiceId}] failed:`, message);
    return jsonResponse({ error: message }, forbidden ? 403 : 502);
  }
});
