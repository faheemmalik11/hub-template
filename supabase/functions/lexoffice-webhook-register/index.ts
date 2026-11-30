import { serviceClient } from "../_shared/supabase.ts";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { callerEmailFromAuthHeader } from "../_shared/payment-auth.ts";
import { requirePermission } from "../_shared/permission.ts";
import { lexofficeKey } from "../_shared/lexoffice-client.ts";

// deno-lint-ignore no-explicit-any
type Db = any;

const PERMISSION = "lexoffice.webhook";
const LEXWARE_API_URL = "https://api.lexware.io/v1";
// Mirrors lexoffice-webhook's own HANDLED_EVENT_TYPES -- registering a type that function does not
// handle would just mean Lexware calls it for events it immediately ignores.
const EVENT_TYPES = ["payment.changed", "voucher.changed", "voucher.deleted"];

interface EventSubscriptionResult {
  eventType: string;
  outcome: "registered" | "already_registered";
}

interface ExistingSubscription {
  eventType?: string;
  callbackUrl?: string;
}

// Confirmed live against a real account, 30 November 2026: the list response wraps its array in
// `content`, not a bare array, and each entry carries eventType as a single string, not an array --
// both settle a doc-vs-doc contradiction in Lexware's own site that could not otherwise be trusted.
async function existingSubscriptions(apiKey: string): Promise<ExistingSubscription[]> {
  const response = await fetch(`${LEXWARE_API_URL}/event-subscriptions`, {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Lexware event-subscriptions list answered ${response.status}: ${body}`);
  }
  const parsed = (await response.json()) as { content?: ExistingSubscription[] };
  return parsed.content ?? [];
}

async function registerEventType(
  apiKey: string,
  eventType: string,
  callbackUrl: string,
  alreadyRegistered: Set<string>,
): Promise<EventSubscriptionResult> {
  if (alreadyRegistered.has(eventType)) return { eventType, outcome: "already_registered" };

  const response = await fetch(`${LEXWARE_API_URL}/event-subscriptions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ eventType, callbackUrl }),
  });
  if (response.ok) return { eventType, outcome: "registered" };

  const body = await response.text();
  throw new Error(`Lexware event-subscriptions create for ${eventType} answered ${response.status}: ${body}`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "method not allowed" }, 405);

  const db: Db = serviceClient();

  try {
    const callerEmail = callerEmailFromAuthHeader(req);
    await requirePermission(db, callerEmail, PERMISSION);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    if (!supabaseUrl) throw new Error("SUPABASE_URL is not set in the function env");
    const callbackUrl = `${supabaseUrl}/functions/v1/lexoffice-webhook`;

    const apiKey = await lexofficeKey(db);
    const alreadyRegistered = new Set(
      (await existingSubscriptions(apiKey))
        .filter((subscription) => subscription.callbackUrl === callbackUrl)
        .map((subscription) => subscription.eventType)
        .filter((eventType): eventType is string => !!eventType),
    );
    const results: EventSubscriptionResult[] = [];
    for (const eventType of EVENT_TYPES) {
      results.push(await registerEventType(apiKey, eventType, callbackUrl, alreadyRegistered));
    }

    return jsonResponse({ callbackUrl, results });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const forbidden = /permission|not active|caller identity/i.test(message);
    if (!forbidden) console.error("lexoffice-webhook-register failed:", message);
    return jsonResponse({ error: message }, forbidden ? 403 : 502);
  }
});
