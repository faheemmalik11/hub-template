// Microsoft Graph, app-only (client-credentials grant), for filing a copy of an outgoing invoice
// into SharePoint. Credentials come from the Email channel's own stored Graph secret — the same
// one src/lib/graph/auth.server.ts reads on the Hub side. No credential of its own is written for
// this: unlike book-keeping's own per-channel filing (which needs one because its Python process
// resolves a credential strictly by ingestion channel key), this Edge Function has no such
// constraint and can read the Email channel's secret directly, the same way
// _shared/propstack-client.ts already reads its own tenant-wide one.

import { looksSealed, openSealed } from "./sealed.ts";
import { TABLE } from "./tables.ts";

// deno-lint-ignore no-explicit-any
type Db = any;

const GRAPH_BASE = "https://graph.microsoft.com/v1.0";
const MAILBOX_KIND = "mailbox";
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_ATTEMPTS = 4;
const RETRY_BASE_DELAY_MS = 1_000;
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

export class NameTaken extends Error {}

// Infrastructure, not the document's fault: a network blip, a timeout, or Graph itself asking to
// be retried (429/5xx). Caught by the caller's own retry loop, never surfaced as a user-facing
// filing_error until every attempt has failed — same split pipeline-failure-handling draws for
// book-keeping's own channel adapters.
export class TransientGraphError extends Error {}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// "mailbox" above is the channel's KIND, not its key — van Oepen's own mailbox channel is keyed
// "email_imap", not "mailbox". Mirrors src/lib/inbox/channel-credentials.server.ts's
// channelKeyOf(): the channels table maps kind to the real key, same tie-break (lowest position)
// when more than one channel shares a kind.
async function mailboxChannelKey(db: Db): Promise<string> {
  const { data, error } = await db
    .from(TABLE.channels)
    .select("key, position")
    .eq("kind", MAILBOX_KIND);
  if (error) throw error;
  const rows = (data as { key: string; position: number }[]) ?? [];
  const key = [...rows].sort((a, b) => a.position - b.position)[0]?.key;
  if (!key) throw new Error("no mailbox channel is configured");
  return key;
}

async function readCredential(db: Db, channelKey: string, name: string): Promise<string> {
  const { data, error } = await db
    .from(TABLE.credentials)
    .select("value")
    .eq("channel_key", channelKey)
    .eq("name", name)
    .maybeSingle();
  if (error) throw error;
  const stored = (data as { value: string | null } | null)?.value;
  if (!stored) throw new Error(`${name} is not stored for the Email channel`);
  if (!looksSealed(stored)) return stored;
  const tenantKey = Deno.env.get("TENANT_SECRET_KEY");
  if (!tenantKey) throw new Error("TENANT_SECRET_KEY is not set as a secret of this function");
  return await openSealed(stored, tenantKey, channelKey, name);
}

// Every fetch to Microsoft goes through here: a hung connection or DNS failure throws a plain
// TypeError, not a Response, so it is caught and reclassified as transient the same as a 503 would
// be — neither one says anything about the document being filed.
async function graphRequest(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new TransientGraphError(`could not reach Microsoft Graph: ${message}`);
  }
}

export async function getGraphAccessToken(db: Db): Promise<string> {
  const channelKey = await mailboxChannelKey(db);
  const [tenant, clientId, clientSecret] = await Promise.all([
    readCredential(db, channelKey, "GRAPH_TENANT_ID"),
    readCredential(db, channelKey, "GRAPH_CLIENT_ID"),
    readCredential(db, channelKey, "GRAPH_CLIENT_SECRET"),
  ]);

  const res = await graphRequest(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: clientId,
      client_secret: clientSecret,
      scope: "https://graph.microsoft.com/.default",
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    const message = `Graph token exchange failed (${res.status}): ${body.slice(0, 300)}`;
    if (RETRYABLE_STATUS.has(res.status)) throw new TransientGraphError(message);
    throw new Error(message);
  }
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) throw new Error("Graph token exchange succeeded but returned no access_token.");
  return data.access_token;
}

interface ParsedBinding {
  driveId: string;
  itemId: string;
}

// `driveId!itemId`, split on the LAST separator — a drive id can itself contain one. Mirrors
// book-keeping's own graph_drive.py::file, the proven-live reference for this binding shape.
export function parseBinding(binding: string): ParsedBinding {
  const sep = binding.lastIndexOf("!");
  if (sep <= 0 || sep === binding.length - 1) {
    throw new Error(`${binding} is not a document-library destination (driveId!itemId)`);
  }
  return { driveId: binding.slice(0, sep), itemId: binding.slice(sep + 1) };
}

function escapedName(name: string): string {
  return encodeURIComponent(name.replaceAll("'", "''"));
}

interface DriveItem {
  id: string;
  name: string;
  webUrl?: string;
  folder?: unknown;
}

// One PUT, no upload session — every outgoing-invoice PDF is well under Graph's 4 MB simple-upload
// limit. `conflictBehavior=fail` refuses to overwrite silently; a 409 means that name already
// exists in the folder, surfaced as NameTaken so the caller can decide what that means.
export async function uploadFileToDrive(
  token: string,
  driveId: string,
  folderItemId: string,
  filename: string,
  bytes: Uint8Array,
): Promise<{ id: string; webUrl: string }> {
  const url =
    `${GRAPH_BASE}/drives/${driveId}/items/${folderItemId}:/${escapedName(filename)}:/content` +
    "?@microsoft.graph.conflictBehavior=fail";

  const res = await graphRequest(url, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/octet-stream" },
    body: bytes as BodyInit,
  });
  if (res.status === 409) throw new NameTaken(`${filename} already exists in that folder`);
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    const message = `Graph upload of ${filename} failed (${res.status}): ${body.slice(0, 300)}`;
    if (RETRYABLE_STATUS.has(res.status)) throw new TransientGraphError(message);
    throw new Error(message);
  }
  const item = (await res.json()) as DriveItem;
  return { id: item.id, webUrl: item.webUrl ?? "" };
}

interface GraphChildrenPage {
  value: DriveItem[];
  "@odata.nextLink"?: string;
}

// Mirrors book-keeping's own graph_drive/client.py::child_by_name: lists every child (paginated,
// Graph never returns more than ~200 at once) and matches case-insensitively, since Graph itself
// treats folder names that way.
async function childByName(
  token: string,
  driveId: string,
  parentItemId: string,
  name: string,
): Promise<DriveItem | null> {
  const wanted = name.trim().toLowerCase();
  let url: string | undefined =
    `${GRAPH_BASE}/drives/${driveId}/items/${parentItemId}/children?$select=id,name,webUrl,folder&$top=200`;
  while (url) {
    const res = await graphRequest(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      const message = `Graph listing of ${parentItemId} failed (${res.status}): ${body.slice(0, 300)}`;
      if (RETRYABLE_STATUS.has(res.status)) throw new TransientGraphError(message);
      throw new Error(message);
    }
    const page = (await res.json()) as GraphChildrenPage;
    const match = page.value.find((item) => item.name.trim().toLowerCase() === wanted);
    if (match) return match;
    url = page["@odata.nextLink"];
  }
  return null;
}

// Mirrors book-keeping's own graph_drive/client.py::ensure_folder exactly: the id of a child
// folder, created if it is not there yet. `conflictBehavior=fail` on create means two invocations
// racing each other produce a 409 rather than two folders of the same name — reread on that 409
// and use whichever one won, rather than erroring a legitimate concurrent filing attempt.
export async function ensureFolder(
  token: string,
  driveId: string,
  parentItemId: string,
  name: string,
): Promise<string> {
  const existing = await childByName(token, driveId, parentItemId, name);
  if (existing) {
    if (!("folder" in existing) || !existing.folder) {
      throw new Error(`"${name}" exists in that folder but is a file, not a folder`);
    }
    return existing.id;
  }
  const res = await graphRequest(`${GRAPH_BASE}/drives/${driveId}/items/${parentItemId}/children`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name, folder: {}, "@microsoft.graph.conflictBehavior": "fail" }),
  });
  if (res.status === 409) {
    const racedWith = await childByName(token, driveId, parentItemId, name);
    if (racedWith && "folder" in racedWith && racedWith.folder) return racedWith.id;
    throw new Error(`${name} could not be created or found after a conflict`);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    const message = `Graph could not create folder ${name} (${res.status}): ${body.slice(0, 300)}`;
    if (RETRYABLE_STATUS.has(res.status)) throw new TransientGraphError(message);
    throw new Error(message);
  }
  const created = (await res.json()) as DriveItem;
  return created.id;
}

// Walks a list of folder names from a root, creating each level that is missing, and returns the
// deepest one's id. `["01_RECHNUNGEN_EINNAHMEN", "2026", "12_2026"]` from the channel's own root.
export async function ensureFolderPath(
  token: string,
  driveId: string,
  rootItemId: string,
  segments: readonly string[],
): Promise<string> {
  let current = rootItemId;
  for (const segment of segments) {
    current = await ensureFolder(token, driveId, current, segment);
  }
  return current;
}

const NAME_COLLISION_ATTEMPTS = 5;

// "invoice.pdf" -> "invoice (2).pdf": the counter goes before the extension, not after it.
function countedUpName(name: string, at: number): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? `${name.slice(0, dot)} (${at})${name.slice(dot)}` : `${name} (${at})`;
}

// One rule for every filing path in this system: a name collision — including a retry of this
// exact invoice's own earlier, crashed attempt — never means "claim whatever is already there as
// mine" (that is what let a true collision misattribute two different invoices' files to each
// other before this); it means count the name up. Exactly book-keeping's own
// core/engine/publishing.py::_file_it/_counted_up: "both files stay, neither is overwritten" is
// one rule for every clash, deliberately with no self-recognition special case — a crash-then-
// retry producing one harmless extra numbered copy is the accepted cost of that simplicity, not a
// gap to engineer around.
export async function uploadFileCountingUp(
  token: string,
  driveId: string,
  folderItemId: string,
  filename: string,
  bytes: Uint8Array,
): Promise<{ id: string; webUrl: string; filedAs: string }> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= NAME_COLLISION_ATTEMPTS; attempt++) {
    const name = attempt === 1 ? filename : countedUpName(filename, attempt);
    try {
      const item = await uploadFileToDrive(token, driveId, folderItemId, name, bytes);
      return { ...item, filedAs: name };
    } catch (error) {
      if (!(error instanceof NameTaken)) throw error;
      lastError = error;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error(`could not find a free name for ${filename} after ${NAME_COLLISION_ATTEMPTS} attempts`);
}

// Retries ONLY a transient failure (network, timeout, 429/5xx) — anything else (a bad binding, a
// real permission refusal, NameTaken) is the caller's to decide about immediately, not something
// three more attempts would fix. Exponential backoff, same shape as lexoffice-client.ts's own.
export async function withGraphRetry<T>(attempt: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    try {
      return await attempt();
    } catch (error) {
      if (!(error instanceof TransientGraphError)) throw error;
      lastError = error;
      if (i < MAX_ATTEMPTS - 1) await sleep(RETRY_BASE_DELAY_MS * 2 ** i);
    }
  }
  throw lastError;
}
