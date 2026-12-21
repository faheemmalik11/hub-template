import type { ReactNode } from "react";

import { Skeleton } from "../../ui/skeleton";
import { ErrorState } from "../../components/feedback/query-states";
import type { ProfileAdapter } from "../../adapters/profile";
import { AccessCard } from "./access-card";
import { AccountCard } from "./account-card";
import { PasswordCard } from "./password-card";
import { englishProfileLabels, type ProfileLabels } from "./labels";

export interface ProfilePageProps {
  adapter: ProfileAdapter;
  labels?: ProfileLabels;
  security?: ReactNode;
  accessAction?: ReactNode;
}

/** Everything a person may change about their own account, plus what their account may do. */
export function ProfilePage({
  adapter,
  labels = englishProfileLabels,
  security,
  accessAction,
}: ProfilePageProps) {
  const profileQuery = adapter.useProfile();

  return (
    <div>
      <div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
          {labels.title}
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{labels.subtitle}</p>
      </div>

      <div className="mt-6 max-w-6xl">
        {profileQuery.isError ? (
          <ErrorState error={profileQuery.error} onRetry={profileQuery.refetch} />
        ) : profileQuery.isLoading || !profileQuery.data ? (
          <Skeleton className="h-96 w-full" />
        ) : (
          <div className="grid items-start gap-3 lg:grid-cols-2">
            <div className="space-y-3">
              <AccountCard user={profileQuery.data} adapter={adapter} labels={labels} />
              <PasswordCard adapter={adapter} labels={labels} />
              {security}
            </div>
            <AccessCard
              user={profileQuery.data}
              adapter={adapter}
              labels={labels}
              action={accessAction}
            />
          </div>
        )}
      </div>
    </div>
  );
}
