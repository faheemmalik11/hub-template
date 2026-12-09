import { useCallback, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

import type { NotificationItem } from "@/components/notifications/types";
import { useAuth } from "@/lib/auth";
import { useNotificationSettings, useSaveNotificationSettings } from "@/data";
import { ASSIGNED_KEY_PREFIX, REFERRER_ADDRESS_KEY_PREFIX } from "./use-notification-items";

// Keys built from one record's own id, so dismissing one never grows past the number of records
// that have ever carried this alert. Once the record no longer needs the alert (paid, assigned
// elsewhere, address filled in) its key is gone from `items` for good, and the dismissal recorded
// for it serves no further purpose -- left alone, bell_ack would gain one permanent entry per
// invoice and per referrer this account has ever dealt with.
const PRUNABLE_KEY_PREFIXES = [ASSIGNED_KEY_PREFIX, REFERRER_ADDRESS_KEY_PREFIX];

/**
 * PER-ROW acknowledgement, shared by every alert surface (bell, dashboard strip, notifications
 * page). Acknowledging an item (following it or dismissing it) hides it until its count GROWS
 * past what was acknowledged. Standing work counts (23 overdue) cannot be cleared by clicking,
 * so without this a visited row would nag for ever; with it a surface only shows what the
 * reader has not acted on yet. Falling counts (work got done) lower the snapshot silently; only
 * new arrivals bring a row back. Stored in the user's settings row
 * (notification_settings.bell_ack), so it follows them across devices.
 *
 * The React Query cache is the ONE copy every surface reads and writes. Each surface used to keep
 * its own local snapshot, which went stale the moment another surface saved: dismissing a row on
 * the dashboard then wrote that stale copy back and resurrected whatever had been acknowledged in
 * the bell.
 */
export function useNotificationAcks(
  items: NotificationItem[],
  // Whether any source items is built from is still loading. Pruning reads "not in items" as
  // "resolved", which a source still loading cannot tell apart from a source that came back
  // empty -- running it against a partial items list would delete a live key for a document or
  // referrer that is simply not in yet.
  loading = false,
): {
  visible: NotificationItem[];
  isAcked: (item: NotificationItem) => boolean;
  acknowledge: (item: NotificationItem) => void;
  acknowledgeAll: (toAck: NotificationItem[]) => void;
} {
  const { appUserId } = useAuth();
  const qc = useQueryClient();
  const settingsQ = useNotificationSettings(appUserId ?? null);
  const saveSettings = useSaveNotificationSettings(appUserId ?? null);
  const acked = settingsQ.data?.bell_ack ?? {};

  const write = useCallback(
    (next: Record<string, number>) => {
      const key = ["notification-settings", appUserId ?? null];
      qc.setQueryData(key, (old: unknown) =>
        old && typeof old === "object" ? { ...old, bell_ack: next } : old,
      );
      saveSettings.mutate(
        { bell_ack: next },
        // A failed write must not leave the row hidden on screen and visible again after a
        // reload: resync from the server so what is shown is what is stored.
        { onError: () => void qc.invalidateQueries({ queryKey: ["notification-settings"] }) },
      );
    },
    [qc, appUserId, saveSettings],
  );

  useEffect(() => {
    if (loading) return;
    const currentKeys = new Set(items.map((item) => item.key));
    const next = { ...acked };
    let changed = false;
    for (const item of items) {
      if (item.ack) continue;
      const a = acked[item.key];
      if (a !== undefined && item.count < a) {
        next[item.key] = item.count;
        changed = true;
      }
    }
    for (const key of Object.keys(acked)) {
      if (currentKeys.has(key)) continue;
      if (!PRUNABLE_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) continue;
      delete next[key];
      changed = true;
    }
    if (changed) write(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, loading]);

  const ackKey = (item: NotificationItem) => item.ack?.key ?? item.key;
  const ackValue = (item: NotificationItem) => item.ack?.value ?? item.count;

  const isAcked = (item: NotificationItem) => {
    if (item.passive) return true;
    const a = acked[ackKey(item)];
    return a !== undefined && ackValue(item) <= a;
  };

  // Several items can share one ack key (every ping shares "ping:at"), so acknowledging has to
  // raise that key to the highest value seen, never just overwrite it with whichever item happens
  // to be last -- an older ping acknowledged after a newer one must not regress the cutoff and
  // bring the newer one back as unread.
  const raise = (current: Record<string, number>, key: string, value: number) => ({
    ...current,
    [key]: current[key] !== undefined ? Math.max(current[key], value) : value,
  });

  return {
    visible: items.filter((item) => !isAcked(item)),
    isAcked,
    acknowledge: (item) => write(raise(acked, ackKey(item), ackValue(item))),
    acknowledgeAll: (toAck) => {
      if (toAck.length === 0) return;
      let next = { ...acked };
      for (const item of toAck) next = raise(next, ackKey(item), ackValue(item));
      write(next);
    },
  };
}
