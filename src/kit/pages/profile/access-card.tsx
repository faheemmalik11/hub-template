import type { ReactNode } from "react";
import { Check } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../ui/card";
import { Skeleton } from "../../ui/skeleton";
import { ErrorState } from "../../components/feedback/query-states";
import type { ProfileAdapter, ProfileUser } from "../../adapters/profile";
import type { ProfileLabels } from "./labels";

export function AccessCard({
  user,
  adapter,
  labels,
  action,
}: {
  user: ProfileUser;
  adapter: ProfileAdapter;
  labels: ProfileLabels;
  action?: ReactNode;
}) {
  const rowsQuery = adapter.useAccessRows(user.permissions);
  const accessLabels = labels.access;
  const rows = rowsQuery.data ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>{accessLabels.title}</CardTitle>
        <CardDescription>{accessLabels.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {rowsQuery.isError ? (
          <ErrorState error={rowsQuery.error} onRetry={rowsQuery.refetch} />
        ) : rowsQuery.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{accessLabels.empty}</p>
        ) : (
          <>
            <ul className="divide-y divide-border">
              {rows.map((row) => (
                <li key={row.key} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-muted text-foreground">
                    <Check className="size-3.5" aria-hidden />
                  </span>
                  <div className="min-w-0 text-sm leading-snug">
                    <div className="font-medium text-foreground">{row.label}</div>
                    {row.description && (
                      <div className="mt-0.5 text-muted-foreground">{row.description}</div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted-foreground">{accessLabels.readOnlyNote}</p>
            {action}
          </>
        )}
      </CardContent>
    </Card>
  );
}
