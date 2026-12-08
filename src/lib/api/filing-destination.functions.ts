// `public.credentials` has no RLS policy, service-role only, so copying a credential needs a
// server function; `channels.settings`/`channel_folders` go through the ordinary client instead.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AppError } from "./errors";
import { TABLE } from "@/config/tables";
import {
  channelCredential,
  channelProvider,
  TENANT_KEY_ENV,
} from "@/lib/inbox/channel-credentials.server";
import { sealForChannel } from "@/lib/inbox/sealed.server";

const GRAPH_NAMES = ["GRAPH_TENANT_ID", "GRAPH_CLIENT_ID", "GRAPH_CLIENT_SECRET"] as const;
const FILING_PREFIX = "FILING_";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

async function db(): Promise<Db> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function hasOwnGraphCredentials(targetChannelKey: string): Promise<boolean> {
  const client = await db();
  const { data, error } = await client
    .from(TABLE.credentials)
    .select("name")
    .eq("channel_key", targetChannelKey)
    .in("name", [...GRAPH_NAMES, ...GRAPH_NAMES.map((name) => `${FILING_PREFIX}${name}`)]);
  if (error) throw error;
  const have = new Set((data as Array<{ name: string }>).map((row) => row.name));
  return GRAPH_NAMES.every((name) => have.has(name) || have.has(`${FILING_PREFIX}${name}`));
}

const InputSchema = z.object({
  targetChannelKey: z.string().min(1),
});

// No-op when the target channel already has its own Graph credentials.
export const copyGraphCredentialsForFiling = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(InputSchema)
  .handler(async ({ data, context }) => {
    if (await hasOwnGraphCredentials(data.targetChannelKey)) return { copied: false };

    const provider = await channelProvider("mailbox");
    if (provider !== "graph" && provider !== null && provider !== "") {
      throw new AppError(
        "Für die Ablage wird ein Microsoft-Konto benötigt, aber die Mailbox-Quelle nutzt keines.",
        422,
        "NO_GRAPH_SOURCE",
      );
    }

    const tenantKey = process.env[TENANT_KEY_ENV];
    if (!tenantKey) {
      throw new AppError(
        `${TENANT_KEY_ENV} ist nicht gesetzt, daher kann kein Schlüssel versiegelt werden.`,
        500,
        "NO_TENANT_KEY",
      );
    }

    const actor =
      (context.claims as { email?: string } | undefined)?.email ??
      (context.userId as string) ??
      "hub";
    const client = await db();

    const rows = await Promise.all(
      GRAPH_NAMES.map(async (name) => {
        const value = await channelCredential("mailbox", name);
        const filingName = `${FILING_PREFIX}${name}`;
        const sealed = await sealForChannel(value, tenantKey, data.targetChannelKey, filingName);
        return {
          channel_key: data.targetChannelKey,
          name: filingName,
          value: sealed,
          updated_by: actor,
        };
      }),
    );

    const { error } = await client
      .from(TABLE.credentials)
      .upsert(rows, { onConflict: "channel_key,name" });
    if (error) throw error;

    return { copied: true };
  });
