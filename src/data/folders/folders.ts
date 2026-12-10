import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { TABLE } from "@/config/tables";
import { SINGLETON_ROW_ID, STALE, actorEmail, insertChangeHistory, sb } from "@/data/client";
import { fetchAllRows, invalidateMatchState, requiredReason } from "@/data/shared";
import { getFilingFolders, getMailboxFolders } from "@/lib/api/inbox-folders.functions";
import { getActorDisplay, type ActorDisplay } from "@/lib/api/actor-display.functions";
import type { Channel, ChannelFolder, ChannelFolderRole } from "@/lib/data/types";

// ---- Mail and Drive settings: RETIRED ----
//
// mail_settings was the Hub's own copy of the document-source configuration, while the pipeline
// read `channels` + `channel_folders`. Two stores for one fact: changing a folder here saved
// successfully and changed nothing about what got ingested.
//
// The hooks that read and wrote it are gone. The table itself is left in place, with its rows: it
// is still the fallback for a tenant whose storage.channel_config resolves to `mail_settings`
// rather than `channels`, which this client's no longer does. See useChannels() below and
// docs/TABLE_NAMING_MIGRATION.md.

// Longer than the usual staleTime: a mailbox's folder structure rarely changes within a session.
const INBOX_FOLDERS_STALE = 5 * 60_000;

/**
 * A stable, deterministic uuid-shaped value derived from a plain-text key.
 *
 * `channels` is keyed on `key text`, and `log_change_history`'s `p_record_id` is a uuid, so a
 * channel's own key cannot be passed straight through. A fresh `crypto.randomUUID()` per call
 * would satisfy the type but give the same channel a different id every time it is logged, which
 * defeats the point: a future per-entity history view needs the same input to always resolve to
 * the same record_id.
 */
async function deterministicUuid(seed: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(seed));
  const bytes = Array.from(new Uint8Array(digest).slice(0, 16), (byte) =>
    byte.toString(16).padStart(2, "0"),
  );
  bytes[6] = ((parseInt(bytes[6], 16) & 0x0f) | 0x50).toString(16).padStart(2, "0");
  bytes[8] = ((parseInt(bytes[8], 16) & 0x3f) | 0x80).toString(16).padStart(2, "0");
  const hex = bytes.join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// Best-effort on purpose, same as every other insertChangeHistory call site in this codebase
// (see src/data/rules/exclusions.ts's logOposRuleChange): a filing-destination save has already
// committed by the time this runs, and a logging hiccup must never turn a successful save into a
// reported failure.
async function logChannelChange(
  recordId: string,
  text: string | null,
  data: Record<string, unknown> | null,
) {
  try {
    await insertChangeHistory("channels", recordId, "updated", text, data);
  } catch (e) {
    console.warn("change_history entry for channel failed", e);
  }
}

async function logChannelFolderChange(
  recordId: string,
  text: string | null,
  data: Record<string, unknown> | null,
) {
  try {
    await insertChangeHistory("channel_folders", recordId, "updated", text, data);
  } catch (e) {
    console.warn("change_history entry for channel folders failed", e);
  }
}

const FILING_FIELD_LABELS: Record<string, string> = {
  filing_destination: "Ablageziel",
  filing_account_kind: "Konto-Typ",
  filing_account: "Ablage-Konto",
  filing_site_url: "SharePoint-Site",
};

export function useActorDisplay(email: string | null) {
  return useQuery({
    queryKey: ["actor_display", email],
    staleTime: INBOX_FOLDERS_STALE,
    enabled: Boolean(email),
    queryFn: async (): Promise<ActorDisplay> =>
      getActorDisplay({ data: { email: email as string } }),
  });
}

/**
 * The document sources, as the pipeline and the admin panel hold them.
 *
 * One store, two editors. The panel provisions a channel and its credentials; the Hub edits which
 * folders it reads and where it files. Both read these tables, so a change in either shows in the
 * other. mail_settings was the Hub's separate copy of the same fact and is no longer read.
 */
export function useChannels() {
  return useQuery({
    queryKey: ["channels"],
    staleTime: STALE,
    queryFn: async (): Promise<Channel[]> => {
      const { data, error } = await sb
        .from(TABLE.channels)
        .select(
          "key, kind, provider, enabled, provider_ref, settings, position, updated_by, updated_at",
        )
        .order("position")
        .order("key");
      if (error) throw error;
      return (data ?? []) as Channel[];
    },
  });
}

export function useChannelFolders() {
  return useQuery({
    queryKey: ["channel_folders"],
    staleTime: STALE,
    queryFn: async (): Promise<ChannelFolder[]> => {
      const { data, error } = await sb
        .from(TABLE.channelFolders)
        .select("channel_key, identity, role, external_id, display_name, well_known_name, position")
        .order("position");
      if (error) throw error;
      return (data ?? []) as ChannelFolder[];
    },
  });
}

// `settings` is merged, never replaced: the column also carries pipeline/panel keys this screen knows nothing about.
export function useUpdateChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      key: string;
      enabled?: boolean;
      settings?: Record<string, unknown>;
    }) => {
      const actor = await actorEmail();
      const patch: Record<string, unknown> = {
        updated_by: actor,
        updated_at: new Date().toISOString(),
      };
      if (args.enabled !== undefined) patch.enabled = args.enabled;
      let previousSettings: Record<string, unknown> | undefined;
      if (args.settings) {
        const { data: current, error: readError } = await sb
          .from(TABLE.channels)
          .select("settings")
          .eq("key", args.key)
          .maybeSingle();
        if (readError) throw readError;
        previousSettings = ((current as { settings?: Record<string, unknown> } | null)?.settings ??
          {}) as Record<string, unknown>;
        patch.settings = {
          ...previousSettings,
          ...args.settings,
        };
      }
      const { data, error } = await sb
        .from(TABLE.channels)
        .update(patch)
        .eq("key", args.key)
        .select("key");
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error(
          "Diese Einstellungen dürfen nur Administratoren ändern. Es wurde nichts gespeichert.",
        );
      }

      if (args.settings && previousSettings) {
        const changedKeys = Object.keys(args.settings).filter(
          (key) => previousSettings![key] !== args.settings![key],
        );
        if (changedKeys.length > 0) {
          const vorher: Record<string, unknown> = {};
          const nachher: Record<string, unknown> = {};
          for (const key of changedKeys) {
            vorher[key] = previousSettings[key] ?? null;
            nachher[key] = args.settings[key];
          }
          const text = `Kanal "${args.key}": ${changedKeys
            .map(
              (key) =>
                `${FILING_FIELD_LABELS[key] ?? key} ${vorher[key] ?? "–"} → ${nachher[key] ?? "–"}`,
            )
            .join(", ")}`;
          const recordId = await deterministicUuid(`channel:${args.key}`);
          await logChannelChange(recordId, text, { vorher, nachher });
        }
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["channels"] });
    },
  });
}

/**
 * Replace the folders bound to one channel in one role.
 *
 * A set difference, not an update: a folder that is still ticked keeps its row, and with it the
 * display name and the delta bookmark scoped to that row. Deleting and re-inserting everything
 * would throw both away and make the next run re-read every folder.
 *
 * `identity` is taken from the rows already there, because it is the account the bindings belong
 * to and only the connection knows it. 'app' is the fallback, which is what a tenant
 * authenticating as the application uses.
 */
export function useSaveChannelFolders() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      channelKey: string;
      role: ChannelFolderRole;
      ids: string[];
      // The name the picker showed, so a binding made here reads as a name in the panel and in
      // the Hub's own fallback, the way one made in the panel already does.
      names?: Record<string, string>;
    }) => {
      const actor = await actorEmail();
      const { data: existingRows, error: readError } = await sb
        .from(TABLE.channelFolders)
        .select("external_id, identity, display_name")
        .eq("channel_key", args.channelKey)
        .eq("role", args.role);
      if (readError) throw readError;
      const existing = (existingRows ?? []) as Array<{
        external_id: string;
        identity: string;
        display_name: string | null;
      }>;
      const identity = existing[0]?.identity ?? "app";
      const have = new Set(existing.map((row) => row.external_id));
      const want = new Set(args.ids);

      const gone = [...have].filter((id) => !want.has(id));
      if (gone.length > 0) {
        const { error } = await sb
          .from(TABLE.channelFolders)
          .delete()
          .eq("channel_key", args.channelKey)
          .eq("role", args.role)
          .in("external_id", gone);
        if (error) throw error;
      }

      const added = args.ids.filter((id) => !have.has(id));
      let insertedRows: Array<{ id: string; external_id: string }> = [];
      if (added.length > 0) {
        const { data: insertedData, error } = await sb
          .from(TABLE.channelFolders)
          .insert(
            added.map((id) => ({
              channel_key: args.channelKey,
              identity,
              role: args.role,
              external_id: id,
              display_name: args.names?.[id] ?? null,
              position: args.ids.indexOf(id),
              added_at: new Date().toISOString(),
              added_by: actor,
            })),
          )
          .select("id, external_id");
        if (error) throw error;
        insertedRows = (insertedData ?? []) as Array<{ id: string; external_id: string }>;
      }

      if (gone.length === 0 && added.length === 0) return;

      const removed = existing.filter((row) => gone.includes(row.external_id));
      const removedSummary = removed.map((row) => row.display_name ?? row.external_id);
      const addedSummary = added.map((id) => args.names?.[id] ?? id);
      const text =
        `Kanal "${args.channelKey}" (${args.role}): ` +
        `Ordner entfernt: ${removedSummary.join(", ") || "–"}; ` +
        `Ordner hinzugefügt: ${addedSummary.join(", ") || "–"}`;
      const recordId =
        insertedRows[0]?.id ??
        (await deterministicUuid(`channel_folder:${args.channelKey}:${args.role}`));
      await logChannelFolderChange(recordId, text, {
        vorher: removed.map((row) => ({
          external_id: row.external_id,
          display_name: row.display_name,
        })),
        nachher: added.map((id) => ({ external_id: id, display_name: args.names?.[id] ?? null })),
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["channel_folders"] });
    },
  });
}

export function useMailboxFolders(enabled = true) {
  return useQuery({
    queryKey: ["mailbox_folders"],
    staleTime: INBOX_FOLDERS_STALE,
    enabled,
    queryFn: () => getMailboxFolders(),
  });
}

export function useFilingFolders(enabled = true) {
  return useQuery({
    queryKey: ["filing_folders"],
    staleTime: INBOX_FOLDERS_STALE,
    enabled,
    queryFn: () => getFilingFolders(),
  });
}
