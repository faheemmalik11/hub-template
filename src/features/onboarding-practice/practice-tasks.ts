import type { OnboardingTask } from "@/kit/onboarding";
import type { PermissionKey } from "@/config/permissions";

import { buildCommissionDealPracticeTask } from "./commission-deal-practice-task";
import { buildPracticeInvoiceTask, type PracticeTranslate } from "./practice-invoice-task";
import { buildPaymentFilePracticeTask } from "./payment-file-practice-task";
import { isPracticeAvailable } from "./practice-availability";
import { buildStopCasesPracticeTask } from "./practice-stop-cases-task";

export type { PracticeTranslate } from "./practice-invoice-task";

export function buildPracticeTasks(
  t: PracticeTranslate,
  can: (permission: PermissionKey) => boolean,
): OnboardingTask[] {
  return [
    buildPracticeInvoiceTask(t),
    buildStopCasesPracticeTask(t),
    buildPaymentFilePracticeTask(t),
    buildCommissionDealPracticeTask(t),
  ].filter((task) => isPracticeAvailable(task.id, can));
}

export function findPracticeTask(
  taskId: string,
  t: PracticeTranslate,
  can: (permission: PermissionKey) => boolean,
): OnboardingTask | null {
  return buildPracticeTasks(t, can).find((task) => task.id === taskId) ?? null;
}
