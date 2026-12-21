import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { callerEmailFromAuthHeader } from "../_shared/payment-auth.ts";
import { requirePermission } from "../_shared/permission.ts";
import { serviceClient } from "../_shared/supabase.ts";
import { asIdentifier } from "../_shared/request-body.ts";
import { fetchContact, propstackKey } from "../_shared/propstack-client.ts";

// deno-lint-ignore no-explicit-any
type Db = any;

const PERMISSION = "propstack.deal_values_sync";

// Read-only: shows a human the real name/email behind a referrer_contact_external_id so they can
// match or create the right Hub customer. Never creates or links anything itself -- see
// propstack-seven-fields.md section 2, which recommends a manual-match first slice.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const db: Db = serviceClient();

  try {
    const callerEmail = callerEmailFromAuthHeader(req);
    await requirePermission(db, callerEmail, PERMISSION);

    const body = await req.json().catch(() => ({}));
    const externalId = asIdentifier(body.external_id, 50);
    if (!externalId) return jsonResponse({ error: "external_id is required" }, 400);

    const apiKey = await propstackKey(db);
    const contact = await fetchContact(apiKey, externalId);

    return jsonResponse({
      externalId: String(contact.id),
      name: contact.name?.trim() || [contact.first_name, contact.last_name].filter(Boolean).join(" ").trim() || null,
      email: contact.email ?? null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const forbidden = /permission|not active|caller identity/i.test(message);
    if (!forbidden) console.error("propstack-contact-lookup failed:", message);
    return jsonResponse({ error: message }, forbidden ? 403 : 502);
  }
});
