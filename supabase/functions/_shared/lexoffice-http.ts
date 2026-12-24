import { jsonResponse } from "./cors.ts";
import { HttpError } from "./request-body.ts";
import { featureIsLive, friendlyLexofficeError } from "./lexoffice-client.ts";

export { HttpError };
// deno-lint-ignore no-explicit-any
export async function requireLiveFeature(db: any, featureKey: string): Promise<void> {
  if (!(await featureIsLive(db, featureKey))) {
    throw new HttpError(403, "This feature is switched off for this workspace.");
  }
}

export function failureResponse(functionName: string, error: unknown): Response {
  if (error instanceof HttpError) return jsonResponse({ error: error.message }, error.status);
  const raw = error instanceof Error ? error.message : (error as { message?: string })?.message ??
    String(error);
  if (/permission denied for table/i.test(raw)) {
    console.error(`${functionName} failed:`, raw);
    return jsonResponse({ error: "You are not allowed to do this." }, 403);
  }
  if (/permission|not active|caller identity/i.test(raw)) {
    return jsonResponse({ error: raw }, 403);
  }
  console.error(`${functionName} failed:`, raw);
  return jsonResponse({ error: friendlyLexofficeError(raw) }, 502);
}

export function constantTimeEqual(left: string, right: string): boolean {
  const encoder = new TextEncoder();
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  let difference = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return difference === 0;
}
