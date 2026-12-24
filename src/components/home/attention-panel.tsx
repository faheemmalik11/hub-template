import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  MessageCircleQuestion,
  UserCheck,
  XCircle,
} from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import {
  useMeInChain,
  useMyAttentionCounts,
  useMyAttentionItems,
  useSupplierNamesByIds,
} from "@/data";
import { formatEUR } from "@/lib/data/format";
import { useAuth } from "@/lib/auth";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const MAX_PREVIEW = 4;

type BucketKey = "rejected" | "returned" | "assigned";

const BUCKET_STYLE: Record<BucketKey, { icon: typeof XCircle; className: string }> = {
  rejected: {
    icon: XCircle,
    className: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400",
  },
  returned: {
    icon: MessageCircleQuestion,
    className: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-500",
  },
  assigned: { icon: UserCheck, className: "border-border bg-muted/60 text-foreground" },
};

export function HomeAttention() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const me = useMeInChain();

  const countsQ = useMyAttentionCounts(me?.id ?? null, me?.name ?? null);
  const itemsQ = useMyAttentionItems(me?.id ?? null, me?.name ?? null, MAX_PREVIEW, {
    dedupe: true,
  });

  const buckets = useMemo(() => {
    const counts = countsQ.data;
    const ordered: { key: BucketKey; count: number }[] = [
      { key: "rejected", count: counts?.rejected ?? 0 },
      { key: "returned", count: counts?.returned ?? 0 },
      { key: "assigned", count: counts?.assignedOnly ?? 0 },
    ];
    return ordered.filter((bucket) => bucket.count > 0);
  }, [countsQ.data]);

  const total = buckets.reduce((sum, bucket) => sum + bucket.count, 0);
  const preview = useMemo(() => itemsQ.data ?? [], [itemsQ.data]);
  const supplierName =
    useSupplierNamesByIds(preview.flatMap((item) => (item.supplierId ? [item.supplierId] : [])))
      .data ?? new Map<string, string>();

  const loading = !!me && (countsQ.isLoading || itemsQ.isLoading);
  const failed = countsQ.isError || itemsQ.isError;

  const firstName = (user?.name ?? "").trim().split(/\s+/)[0] ?? "";
  const hour = new Date().getHours();
  const partOfDay = hour < 11 ? "Morning" : hour < 18 ? "Day" : "Evening";
  const greeting = firstName
    ? t(`home.attention.greet${partOfDay}`, { name: firstName })
    : t(`home.attention.greet${partOfDay}Anon`);

  if (!me) return null;

  return (
    <section className="mb-4">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">{greeting}</h1>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
        {!loading && total === 0 && !failed && (
          <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
        )}
        <span>
          {loading
            ? t("home.attention.loading")
            : total === 0
              ? t("home.attention.clear")
              : t("home.attention.lead", { count: total })}
        </span>
      </p>

      {loading ? (
        <div className="mt-4 space-y-2">
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      ) : (
        total > 0 && (
          <>
            <div className="mt-4 flex flex-wrap gap-2">
              {buckets.map((bucket) => {
                const { icon: Icon, className } = BUCKET_STYLE[bucket.key];
                return (
                  <span
                    key={bucket.key}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
                      className,
                    )}
                  >
                    <Icon className="size-3.5" />
                    {t(`home.attention.bucket.${bucket.key}`, { count: bucket.count })}
                  </span>
                );
              })}
            </div>

            <ul className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border">
              {preview.map((item) => (
                <li key={item.id}>
                  <Link
                    to="/incoming-invoices/$nr"
                    params={{ nr: item.id }}
                    className="flex flex-col gap-1 px-4 py-3 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-foreground sm:truncate">
                        {(item.supplierId ? supplierName.get(item.supplierId) : null) ??
                          item.issuer ??
                          t("home.unknownSteller")}
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground sm:truncate">
                        {item.invoiceNumber ?? t("home.ohneNr")} ·{" "}
                        {t(`home.attention.reason.${item.bucket}`)}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-sm font-medium tabular-nums text-foreground">
                        {formatEUR(item.amountGross)}
                      </span>
                      <ArrowRight className="size-4 text-muted-foreground/40" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>

            {total > preview.length && (
              <Link
                to="/incoming-invoices"
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand-dark underline-offset-4 hover:underline"
              >
                {t("home.attention.more", { count: total - preview.length })}
                <ArrowRight className="size-3.5" />
              </Link>
            )}
          </>
        )
      )}

      {failed && (
        <p className="mt-3 inline-flex items-center gap-2 text-xs text-amber-700 dark:text-amber-500">
          <AlertTriangle className="size-3.5" />
          {t("home.attention.error")}
        </p>
      )}
    </section>
  );
}
