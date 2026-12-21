import { useMemo } from "react";
import { MessageSquare, UserPlus } from "lucide-react";

import type { NotificationCategory, NotificationItem } from "@/components/notifications/types";
import { useAuth } from "@/lib/auth";
import {
  useActingAs,
  useBankMatchingCounts,
  useInvoicesAssignedToMe,
  useInvoicesRejectedToMe,
  useInvoicesReturnedToMe,
  useNotificationCounts,
  useNotificationSettings,
  usePingsForMe,
  usePipelineHealth,
  useReferrersWithMissingAddress,
  useSentPings,
} from "@/data";
import { formatDateTimeShort, formatEUR, formatRelativeTime } from "@/lib/data/format";
import { readNotificationTarget, targetLabelKey } from "@/lib/data/notification-target";
import { FOCUS_ROWS, focusSince, linkFromPath } from "@/lib/focus-targets";
import { useTranslation } from "@/lib/i18n";

const PING_ACK_KEY = "ping:at";
const PING_KEY_PREFIX = "ping:id:";
const PING_SENT_PREFIX = "ping:sent:";
const PING_HISTORY = 5;
// One key per assigned receipt, so the bell can link each to its own document. All of them share
// the single "assigned" toggle on /benachrichtigungen. Exported so useNotificationAcks can prune
// an acked key once its document is no longer assigned, instead of keeping one entry per document
// this account has ever dismissed, forever.
export const ASSIGNED_KEY_PREFIX = "zuweisung:id:";
// One key per referrer, same reasoning as assigned receipts above: each links to its own customer.
export const REFERRER_ADDRESS_KEY_PREFIX = "tippgeber-adresse:id:";

// A system ping's note is a template key + params (send_system_ping, 0020_system_notifications.sql),
// translated here so an English-UI reader never sees German prose. A person's own ping still
// carries a plain `note` string and is read as-is; rows written before this migration are the same
// shape, so this reads both.
function readPingNote(
  payload: { note?: string; note_key?: string; note_params?: Record<string, unknown> },
  t: (key: string, params?: Record<string, unknown>) => string,
): string | undefined {
  if (!payload.note_key) return payload.note?.trim();
  const params: Record<string, unknown> = { ...payload.note_params };
  if (typeof params.amount === "number") params.amount = formatEUR(params.amount);
  if (typeof params.type === "string") params.type = t(`brokerBonuses.types.${params.type}`);
  if ("name" in params && !params.name) params.name = t("notifications.sys.unknownReferrer");
  const key =
    payload.note_key === "bonusDecidedRejected" && params.note
      ? "bonusDecidedRejectedWithNote"
      : payload.note_key;
  return t(`notifications.sys.${key}`, params);
}

/**
 * The one source for "what needs attention right now". The bell, the dashboard alert strip and
 * the notifications page all read THIS list, so a count shown in one place is the same count in
 * every other. Items are already translated, already filtered to count > 0, and respect the
 * user's bell toggles (an explicit false hides the row, a missing key is ON).
 */
function pingLink(path: string, kind: string | null) {
  const link = linkFromPath(path);
  if (link.search || !kind || kind === "page") return link;
  return { ...link, search: { focus: "record" } };
}

export function useNotificationItems(): {
  items: NotificationItem[];
  seenAt: string | null;
  loading: boolean;
} {
  const { t } = useTranslation();
  const { appUserId } = useAuth();
  const countsQ = useNotificationCounts(appUserId ?? null);
  const { actingAs } = useActingAs();
  const returnedQ = useInvoicesReturnedToMe(actingAs?.id ?? null, actingAs?.name ?? null);
  const rejectedQ = useInvoicesRejectedToMe(actingAs?.id ?? null, actingAs?.name ?? null);
  const assignedQ = useInvoicesAssignedToMe(actingAs?.id ?? null);
  const bankQ = useBankMatchingCounts();
  const healthQ = usePipelineHealth();
  const settingsQ = useNotificationSettings(appUserId ?? null);
  const pingsQ = usePingsForMe(appUserId ?? null);
  const sentPingsQ = useSentPings(appUserId ?? null);
  const referrerAddressQ = useReferrersWithMissingAddress();

  const counts = countsQ.data;
  const returned = returnedQ.data?.length ?? 0;
  const rejected = rejectedQ.data?.length ?? 0;
  // One row per assigned receipt rather than a single count, for the same reason the pings below
  // are per-ping: a count linking to the unfiltered invoice list answers "how many" and not
  // "which", and there is no assigned-to-me filter on that list to link into. Each row goes
  // straight to the receipt it is about. The list is naturally short -- it only holds receipts
  // still in the approval phase, and it empties itself as they move on.
  const assigned = useMemo(() => assignedQ.data ?? [], [assignedQ.data]);
  const error = healthQ.data?.errorCount ?? 0;
  const bellEvents = useMemo(() => settingsQ.data?.bell_events ?? {}, [settingsQ.data]);
  const bellAck = useMemo(() => settingsQ.data?.bell_ack ?? {}, [settingsQ.data]);
  const pingAckAt = bellAck[PING_ACK_KEY] ?? 0;
  const recentPings = useMemo(() => {
    const list = pingsQ.data ?? [];
    const unread = list.filter((ping) => Date.parse(ping.created_at) > pingAckAt);
    const read = list
      .filter((ping) => Date.parse(ping.created_at) <= pingAckAt)
      .slice(0, PING_HISTORY);
    return [...unread, ...read];
  }, [pingsQ.data, pingAckAt]);
  const sentPings = useMemo(
    () => (sentPingsQ.data ?? []).slice(0, PING_HISTORY),
    [sentPingsQ.data],
  );
  const referrersWithMissingAddress = useMemo(
    () => referrerAddressQ.data ?? [],
    [referrerAddressQ.data],
  );

  const items = useMemo<NotificationItem[]>(() => {
    const all: NotificationItem[] = [
      {
        key: "neu",
        label: t("settings.event.neu"),
        message: t("notifications.msg.new", { count: counts?.newDocuments ?? 0 }),
        count: counts?.newDocuments ?? 0,
        tone: "default",
        link: {
          to: "/incoming-invoices",
          search: counts?.newSince ? { focus: focusSince(counts.newSince) } : undefined,
        },
      },
      {
        key: "query",
        label: t("settings.event.query"),
        message: t("notifications.msg.query", { count: returned }),
        count: returned,
        tone: "warn",
        link: { to: "/incoming-invoices", search: { workflow: "query", focus: FOCUS_ROWS } },
      },
      {
        key: "rejected",
        label: t("settings.event.rejected"),
        message: t("notifications.msg.rejected", { count: rejected }),
        count: rejected,
        tone: "danger",
        link: { to: "/incoming-invoices", search: { workflow: "rejected", focus: FOCUS_ROWS } },
      },
      {
        key: "zuPruefen",
        label: t("settings.event.zuPruefen"),
        message: t("notifications.msg.needsReview", { count: counts?.zuCheck ?? 0 }),
        count: counts?.zuCheck ?? 0,
        tone: "warn",
        link: { to: "/incoming-invoices", search: { status: "needs_review", focus: FOCUS_ROWS } },
      },
      {
        key: "faellig",
        label: t("settings.event.faellig"),
        message: t("notifications.msg.overdue", { count: counts?.due ?? 0 }),
        count: counts?.due ?? 0,
        tone: "danger",
        link: {
          to: "/open-items",
          search: { type: "incoming", due: "ueberfaellig", focus: FOCUS_ROWS },
        },
      },
      {
        key: "suggestions",
        label: t("settings.event.suggestions"),
        message: t("notifications.msg.suggestions", { count: bankQ.data?.suggestion ?? 0 }),
        count: bankQ.data?.suggestion ?? 0,
        tone: "warn",
        link: { to: "/bank-transactions", search: { matching: "suggestion" } },
      },
      {
        key: "fehler",
        label: t("settings.event.fehler"),
        message: t("notifications.msg.errors", { count: error }),
        count: error,
        tone: "danger",
        link: { to: "/activity-log" },
      },
    ];
    for (const doc of assigned) {
      const number = doc.invoice_number?.trim();
      all.push({
        key: `${ASSIGNED_KEY_PREFIX}${doc.id}`,
        label: t("settings.event.assigned"),
        message: t("notifications.msg.assignedOne", {
          doc: number || t("notifications.noNumber"),
        }),
        count: 1,
        tone: "warn",
        highlight: number || undefined,
        icon: UserPlus,
        link: { to: `/incoming-invoices/${doc.id}`, search: { focus: "status" } },
      });
    }
    for (const referrer of referrersWithMissingAddress) {
      all.push({
        key: `${REFERRER_ADDRESS_KEY_PREFIX}${referrer.id}`,
        label: t("settings.event.referrerAddress"),
        message: t("notifications.msg.referrerAddressMissing", { name: referrer.name }),
        count: 1,
        tone: "warn",
        highlight: referrer.name,
        link: { to: `/customers/${referrer.id}`, search: { focus: "address" } },
      });
    }
    for (const ping of recentPings) {
      const sender = ping.payload.from_name?.trim();
      const note = readPingNote(ping.payload, t);
      // WHICH SCREEN IT IS ABOUT. The message says who wants what; without this it does not say
      // what the thing IS, so a row in the bell reads the same whether it points at an invoice, a
      // supplier or a payment. Resolved from the target rather than from a column per record type
      // (migration 20260911100000), and it reads the legacy shape too.
      const target = readNotificationTarget(ping.payload as Record<string, unknown>);
      const targetName = target.kind ? t(targetLabelKey(target.kind)) : null;
      all.push({
        key: `${PING_KEY_PREFIX}${ping.id}`,
        label: sender ? t("notifications.pingFrom", { name: sender }) : t("settings.event.ping"),
        message: sender
          ? note
            ? t("notifications.pingFromWithNote", { name: sender, note })
            : t("notifications.pingFrom", { name: sender })
          : t("notifications.msg.ping", { count: 1 }),
        count: 1,
        tone: "warn",
        // The screen, not the sender: the name is already in the message, and saying it twice
        // costs the row the one fact it was missing.
        highlight: targetName ?? sender,
        icon: MessageSquare,
        at: ping.created_at,
        atLabel: formatRelativeTime(ping.created_at),
        dateLabel: formatDateTimeShort(ping.created_at),
        ack: { key: PING_ACK_KEY, value: Date.parse(ping.created_at) },
        // One path, whatever it points at. Nothing here has to know what an invoice is any more.
        link: target.path
          ? pingLink(target.path, target.kind)
          : { to: "/notifications", search: { tab: "meldungen" } },
      });
    }
    for (const ping of sentPings) {
      const to = ping.recipient?.name?.trim();
      const note = ping.payload.note?.trim();
      all.push({
        key: `${PING_SENT_PREFIX}${ping.id}`,
        label: t("notifications.pingSent", { name: to ?? "" }),
        message: note
          ? t("notifications.pingSentWithNote", { name: to ?? "", note })
          : t("notifications.pingSent", { name: to ?? "" }),
        count: 1,
        tone: "default",
        passive: true,
        highlight: to,
        icon: MessageSquare,
        at: ping.created_at,
        atLabel: formatRelativeTime(ping.created_at),
        dateLabel: formatDateTimeShort(ping.created_at),
        link: ping.payload.transaction_id
          ? // A ping about a payment with no document behind it: the row to look at is the
            // transaction, not an invoice, and there may be no invoice at all.
            { to: `/bank-transactions/${ping.payload.transaction_id}` }
          : ping.payload.document_id
            ? { to: `/incoming-invoices/${ping.payload.document_id}` }
            : { to: "/notifications", search: { tab: "meldungen" } },
      });
    }
    return all.filter((i) => {
      const toggle = i.key.startsWith(ASSIGNED_KEY_PREFIX)
        ? "assigned"
        : i.key.startsWith(REFERRER_ADDRESS_KEY_PREFIX)
          ? "referrerAddress"
          : i.key.startsWith(PING_KEY_PREFIX) || i.key.startsWith(PING_SENT_PREFIX)
            ? "ping"
            : i.key;
      return i.count > 0 && bellEvents[toggle] !== false;
    });
  }, [
    t,
    counts,
    returned,
    rejected,
    bankQ.data,
    error,
    assigned,
    referrersWithMissingAddress,
    recentPings,
    sentPings,
    bellEvents,
  ]);

  const decorated = useMemo(() => {
    const meta = (
      key: string,
    ): { category?: NotificationCategory; source?: string; action?: string } => {
      if (key === "neu")
        return {
          category: "info",
          source: t("notifications.source.intake"),
          action: t("notifications.action.view"),
        };
      if (key === "query" || key === "rejected" || key === "zuPruefen")
        return {
          source: t("notifications.source.review"),
          action: t("notifications.action.review"),
        };
      if (key === "faellig")
        return {
          source: t("notifications.source.invoices"),
          action: t("notifications.action.review"),
        };
      if (key === "suggestions")
        return {
          source: t("notifications.source.bankMatching"),
          action: t("notifications.action.reviewMatches"),
        };
      if (key === "fehler")
        return {
          category: "alert",
          source: t("notifications.source.processing"),
          action: t("notifications.action.viewErrors"),
        };
      if (key.startsWith(ASSIGNED_KEY_PREFIX))
        return {
          source: t("notifications.source.assignment"),
          action: t("notifications.action.open"),
        };
      if (key.startsWith(REFERRER_ADDRESS_KEY_PREFIX))
        return {
          source: t("notifications.source.referrerBonuses"),
          action: t("notifications.action.open"),
        };
      if (key.startsWith(PING_SENT_PREFIX)) return { category: "info" };
      return {};
    };
    return items.map((item) => ({ ...item, ...meta(item.key) }));
  }, [items, t]);

  return {
    items: decorated,
    seenAt: counts?.seenAt ?? null,
    loading:
      countsQ.isLoading ||
      returnedQ.isLoading ||
      rejectedQ.isLoading ||
      bankQ.isLoading ||
      assignedQ.isLoading ||
      healthQ.isLoading ||
      referrerAddressQ.isLoading,
  };
}
