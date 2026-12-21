// A Hub-side retry for an incoming document that book-keeping's own pipeline failed to file into
// SharePoint. Scoped to ONE book-keeping filing-target strategy on purpose:
// `channel_root_by_direction_year_and_month` (the template default, one target per document). The
// other live strategy, `company_library`/`company_library_or_the_channels_folder`, resolves up to
// two targets (`filed_company`/`filed_property`) from `companies.filing_binding`/
// `properties.filing_binding` and would mean re-implementing a second piece of book-keeping's own
// routing logic here — real duplication risk, refused deliberately. A document whose tenant is not
// configured for the one strategy this function knows is reported back, never guessed at.
//
// Modelled directly on outgoing-invoice-filing/index.ts's claim-download-upload-record shape, with
// one structural difference: `document_files` has no `filing_requested_at`/`filing_error` columns
// of its own to claim through (those belong to `outgoing_invoice_files`), so the one-row-per-role
// unique index on `document_files (document_id, role)` is the backstop against two concurrent
// retries both trying to insert the same 'filed' row.

import { serviceClient } from "../_shared/supabase.ts";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { asUuid, readJsonObject } from "../_shared/request-body.ts";
import { callerEmailFromAuthHeader, isServiceRoleRequest } from "../_shared/payment-auth.ts";
import { requirePermission } from "../_shared/permission.ts";
import { TABLE } from "../_shared/tables.ts";
import { featureIsLive } from "../_shared/lexoffice-client.ts";
import {
  ensureFolderPath,
  getGraphAccessToken,
  parseBinding,
  uploadFileCountingUp,
  withGraphRetry,
} from "../_shared/graph-client.ts";

// deno-lint-ignore no-explicit-any
type Db = any;

const PERMISSION = "documents.sharepoint_filing";
const SUPPORTED_STRATEGY = "channel_root_by_direction_year_and_month";
const FILING_TARGET = "filed";
const DOWNLOAD_ATTEMPTS = 3;
const DOWNLOAD_RETRY_DELAY_MS = 1_000;

// book-keeping's own composition/registry/filing_targets.py::DEFAULT_DIRECTION_FOLDERS -- used
// when a tenant has not configured storage.filing_target_settings.direction_folders at all, which
// is the one case book-keeping itself does not treat as a configuration failure.
const DEFAULT_DIRECTION_FOLDERS: Record<string, string> = { eingang: "incoming", ausgang: "outgoing" };

function log(documentId: string, message: string): void {
  console.log(`incoming-document-filing[${documentId}]: ${message}`);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface LoadedDocument {
  id: string;
  source: string | null;
  document_date: string | null;
  extracted: Record<string, unknown> | null;
  private_hold: boolean;
  source_document_id: string | null;
  status: string | null;
}

async function loadDocument(db: Db, id: string): Promise<LoadedDocument | null> {
  const { data, error } = await db
    .from(TABLE.documents)
    .select("id, source, document_date, extracted, private_hold, source_document_id, status")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function hasOpenFailure(db: Db, documentId: string): Promise<boolean> {
  const { data, error } = await db
    .from(TABLE.filingFailures)
    .select("id")
    .eq("document_id", documentId)
    .eq("target", FILING_TARGET)
    .is("acknowledged_at", null)
    .maybeSingle();
  if (error) throw error;
  return !!data;
}

interface StorageSettings {
  filing_targets?: string;
  filing_target_settings?: { direction_folders?: Record<string, string> };
  naming?: string;
}

async function loadStorageSettings(db: Db): Promise<StorageSettings> {
  const { data, error } = await db.from(TABLE.tenantSettings).select("config").maybeSingle();
  if (error) throw error;
  const config = (data as { config: Record<string, unknown> } | null)?.config;
  return ((config?.storage as StorageSettings | undefined) ?? {}) as StorageSettings;
}

// "2026-12-05" -> ["2026", "12_2026"], matching book-keeping's own channel_root_by_direction_
// year_and_month layout exactly (and outgoing-invoice-filing's own monthSegments).
function monthSegments(documentDate: string | null): string[] {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(documentDate ?? "");
  if (!match) return [];
  const [, year, month] = match;
  return [year, `${month}_${year}`];
}

async function uploadChannelKey(db: Db): Promise<string | null> {
  const { data, error } = await db.from(TABLE.channels).select("key, position").eq("kind", "upload");
  if (error) throw error;
  const rows = (data as { key: string; position: number }[]) ?? [];
  return [...rows].sort((a, b) => a.position - b.position)[0]?.key ?? null;
}

// `documents.source` is the literal word "upload" for a Hub-written row (invoice-upload.functions.ts,
// mirroring book-keeping's own publish_stage.py::document_source) -- never the upload channel's own
// key, which is the admin panel's to choose. Every other source is already the real channel key.
async function channelKeyFor(db: Db, source: string | null): Promise<string | null> {
  if (!source) return null;
  if (source !== "upload") return source;
  return await uploadChannelKey(db);
}

interface ChannelRow {
  enabled: boolean;
  settings: Record<string, unknown> | null;
}

async function loadChannel(db: Db, channelKey: string): Promise<ChannelRow | null> {
  const { data, error } = await db
    .from(TABLE.channels)
    .select("enabled, settings")
    .eq("key", channelKey)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Mirrors book-keeping's own filing_targets.py::channel_root exactly: the channel's own 'filed'
// folder binding, lowest position first, or nothing where none is bound yet.
async function loadFiledBinding(db: Db, channelKey: string): Promise<string | null> {
  const { data, error } = await db
    .from(TABLE.channelFolders)
    .select("external_id, position")
    .eq("channel_key", channelKey)
    .eq("role", FILING_TARGET)
    .order("position", { ascending: true, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  const external = (data as { external_id: string } | null)?.external_id ?? null;
  return external && external.trim() ? external : null;
}

interface OriginalFile {
  filename: string | null;
  storage_bucket: string | null;
  storage_path: string | null;
}

async function loadOriginalFile(db: Db, documentId: string): Promise<OriginalFile | null> {
  const { data, error } = await db
    .from(TABLE.documentFiles)
    .select("filename, storage_bucket, storage_path")
    .eq("document_id", documentId)
    .eq("role", "original")
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function alreadyFiled(db: Db, documentId: string): Promise<boolean> {
  const { data, error } = await db
    .from(TABLE.documentFiles)
    .select("id")
    .eq("document_id", documentId)
    .eq("role", FILING_TARGET)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  return !!data;
}

// Graph (and SharePoint underneath it) refuses these characters in a filename. book-keeping's own
// naming fallback (no convention configured) files the document under the name it arrived under,
// unsanitised -- this is a defensive net against an upload failure, not an attempt to rebuild a
// naming convention.
function sanitisedFilename(name: string, fallbackId: string): string {
  const cleaned = name.replace(/["*:<>?/\\|]/g, "-").replace(/[. ]+$/, "");
  return cleaned || fallbackId;
}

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
  throw new Error(`could not read the document's file after ${DOWNLOAD_ATTEMPTS} attempts: ${lastMessage}`);
}

async function markFailed(db: Db, documentId: string, reason: string): Promise<void> {
  const { error } = await db.rpc("mark_sharepoint_filing_failed", {
    p_document_id: documentId,
    p_target: FILING_TARGET,
    p_reason: reason,
  });
  if (error) console.error(`incoming-document-filing[${documentId}] could not record the failure:`, error.message);
}

async function markResolved(db: Db, documentId: string): Promise<void> {
  const { error } = await db.rpc("mark_sharepoint_filing_resolved", {
    p_document_id: documentId,
    p_target: FILING_TARGET,
  });
  if (error) console.error(`incoming-document-filing[${documentId}] could not record the resolution:`, error.message);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "method not allowed" }, 405);

  const db: Db = serviceClient();
  let documentId = "unknown";

  try {
    if (!(await featureIsLive(db, PERMISSION))) {
      return jsonResponse({ skipped: "feature not live" });
    }
    if (!isServiceRoleRequest(req)) {
      await requirePermission(db, callerEmailFromAuthHeader(req), PERMISSION);
    }

    const body = await readJsonObject(req);
    const validDocumentId = asUuid(body.document_id);
    if (!validDocumentId) {
      return jsonResponse({ error: "document_id must be a valid id" }, 400);
    }
    documentId = validDocumentId;

    const document = await loadDocument(db, documentId);
    if (!document) return jsonResponse({ error: "document not found" }, 404);

    if (document.private_hold) {
      return jsonResponse({ skipped: "a private document is never filed automatically" });
    }
    if (document.source_document_id) {
      return jsonResponse({ skipped: "this document is a copy; its parent owns the filed copy" });
    }
    if (document.status === "duplicate") {
      return jsonResponse({ skipped: "a possible duplicate waits for a person to confirm it first" });
    }

    if (!(await hasOpenFailure(db, documentId))) {
      return jsonResponse({ skipped: "no open filing failure is recorded for this document" });
    }

    if (await alreadyFiled(db, documentId)) {
      await markResolved(db, documentId);
      return jsonResponse({ documentId, skipped: "already filed", resolved: true });
    }

    const storage = await loadStorageSettings(db);
    if ((storage.filing_targets || "") !== SUPPORTED_STRATEGY) {
      return jsonResponse({
        skipped: "unsupported filing strategy for a Hub-side retry",
      });
    }
    if (storage.naming) {
      return jsonResponse({
        skipped: "a custom naming convention is configured for this tenant; a Hub-side retry cannot build that name safely",
      });
    }

    const direction = String((document.extracted as Record<string, unknown> | null)?.richtung ?? "")
      .trim()
      .toLowerCase();
    const directionFolders = { ...DEFAULT_DIRECTION_FOLDERS, ...(storage.filing_target_settings?.direction_folders ?? {}) };
    const branch = directionFolders[direction];
    if (!branch) {
      log(documentId, `skipped — no destination yet for direction ${JSON.stringify(direction)}`);
      return jsonResponse({ skipped: "no destination yet for this document's direction" });
    }

    const channelKey = await channelKeyFor(db, document.source);
    if (!channelKey) {
      return jsonResponse({ skipped: "no channel is configured for this document's source" });
    }

    const channel = await loadChannel(db, channelKey);
    if (!channel || !channel.enabled) {
      return jsonResponse({ skipped: "the channel this document came from is disabled" });
    }
    const filingDestination = (channel.settings as { filing_destination?: string } | null)
      ?.filing_destination;
    if (filingDestination !== "graph") {
      return jsonResponse({ skipped: "this channel files into a service a Hub-side retry cannot reach" });
    }

    const binding = await loadFiledBinding(db, channelKey);
    if (!binding) {
      log(documentId, "skipped — no destination yet, no filed folder bound for this channel");
      return jsonResponse({ skipped: "no filing destination configured for this channel" });
    }

    const original = await loadOriginalFile(db, documentId);
    if (!original || !original.storage_bucket || !original.storage_path) {
      return jsonResponse({ skipped: "no file to file yet" });
    }

    const segments = [branch, ...monthSegments(document.document_date)];
    const why = `the ${channelKey} channel's filed folder, ${segments.join("/")}`;
    const filename = sanitisedFilename(original.filename ?? documentId, documentId);

    let item: { id: string; webUrl: string; filedAs: string };
    let folderItemId = "";
    let driveId = "";
    try {
      const parsed = parseBinding(binding);
      driveId = parsed.driveId;
      const rootItemId = parsed.itemId;
      const bytes = await downloadWithRetry(db, original.storage_bucket, original.storage_path);
      item = await withGraphRetry(async () => {
        const token = await getGraphAccessToken(db);
        folderItemId = await ensureFolderPath(token, driveId, rootItemId, segments);
        return await uploadFileCountingUp(token, driveId, folderItemId, filename, bytes);
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const reason = `could not file '${filename}' into ${why}: ${message}`;
      await markFailed(db, documentId, reason);
      log(documentId, `failed: ${reason}`);
      return jsonResponse({ error: reason }, 502);
    }

    const { error: insertError } = await db.from(TABLE.documentFiles).insert({
      document_id: documentId,
      role: FILING_TARGET,
      filename: item.filedAs,
      external_id: item.id,
      source: "sharepoint",
      storage_bucket: driveId,
      // The FOLDER the copy landed in, not the channel's root -- matches book-keeping's own
      // record_published(folder_id=filed.path), which names the deepest resolved folder.
      storage_path: folderItemId,
      web_url: item.webUrl,
    });
    if (insertError && insertError.code !== "23505") {
      console.error(`incoming-document-filing[${documentId}] filed but could not be recorded:`, insertError.message);
    }

    await markResolved(db, documentId);
    await db
      .from(TABLE.documents)
      .update({ published_at: new Date().toISOString() })
      .eq("id", documentId)
      .is("published_at", null);
    // Mirrors book-keeping's own mark_filed(): filed_at is the canonical "is this filed" column,
    // the one book-keeping's own pending-filing queries check and the one the client reads. Guarded
    // independently of published_at so a retry on a document that already has published_at set (but
    // was filed before this column was written here) still gets filed_at filled in.
    await db
      .from(TABLE.documents)
      .update({ filed_at: new Date().toISOString() })
      .eq("id", documentId)
      .is("filed_at", null);

    log(documentId, `filed as ${item.filedAs}`);
    return jsonResponse({ documentId, filed: true, webUrl: item.webUrl });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const forbidden = /permission|not active|caller identity/i.test(message);
    if (!forbidden) console.error(`incoming-document-filing[${documentId}] failed:`, message);
    return jsonResponse({ error: message }, forbidden ? 403 : 502);
  }
});
