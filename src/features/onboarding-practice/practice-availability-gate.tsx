import type { ReactNode } from "react";

import { NoAccess } from "@/components/layout/no-access";
import { useAuth } from "@/lib/auth";

import { isPracticeAvailable } from "./practice-availability";

export function PracticeAvailabilityGate({
  practiceId,
  children,
}: {
  practiceId: string;
  children: ReactNode;
}) {
  const { can } = useAuth();
  if (!isPracticeAvailable(practiceId, can)) return <NoAccess variant="page" />;
  return <>{children}</>;
}
