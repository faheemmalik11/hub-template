import type { OnboardingCompletionCondition, OnboardingTask } from "./types";

export interface PracticeTaskPlaceholders {
  lastUploadedId: string | null;
  values?: Record<string, string>;
}

function fillPlaceholders(text: string, placeholders: PracticeTaskPlaceholders): string {
  const withValues = Object.entries(placeholders.values ?? {}).reduce(
    (filled, [name, id]) => filled.replaceAll(`{${name}}`, id),
    text,
  );
  return withValues.replaceAll(
    "{lastUploadedId}",
    placeholders.lastUploadedId ?? "{lastUploadedId}",
  );
}

function fillCondition(
  condition: OnboardingCompletionCondition | null,
  placeholders: PracticeTaskPlaceholders,
): OnboardingCompletionCondition | null {
  if (!condition) return null;
  const data = condition.data
    ? Object.fromEntries(
        Object.entries(condition.data).map(([key, value]) => [
          key,
          typeof value === "string" ? fillPlaceholders(value, placeholders) : value,
        ]),
      )
    : undefined;
  return {
    ...condition,
    ...(condition.recordId !== undefined
      ? { recordId: fillPlaceholders(condition.recordId, placeholders) }
      : {}),
    ...(data ? { data } : {}),
  };
}

export interface PracticeRoleOptions {
  userRoles: string[];
  standInInstructions: Record<string, string>;
  /** Step ids that stand in regardless of role, since the Hub itself already did the real action. */
  forcedStandInStepIds?: Set<string>;
  /** Keeps a stand-in step's own type and this condition instead of becoming an unconditional info step. */
  standInCompletionOverrides?: Record<string, OnboardingCompletionCondition>;
  /** Replaces a real (non-stand-in) step's clickTarget, for when the Hub itself sends this learner's own click to a different circle than the default. */
  clickTargetOverrides?: Record<string, string>;
  /** Replaces a real step's instruction, for when the click does more than the default text says. */
  instructionOverrides?: Record<string, string>;
}

export function resolvePracticeTask(
  task: OnboardingTask,
  placeholders: PracticeTaskPlaceholders,
  roleOptions?: PracticeRoleOptions,
): OnboardingTask {
  return {
    ...task,
    steps: task.steps.map((rawStep) => {
      const missingRole =
        Boolean(rawStep.role) &&
        rawStep.role !== "preparer" &&
        !roleOptions?.userRoles.includes(rawStep.role as string);
      const forcedStandIn = roleOptions?.forcedStandInStepIds?.has(rawStep.id) ?? false;
      const completionOverride = roleOptions?.standInCompletionOverrides?.[rawStep.id];
      const step =
        roleOptions && (missingRole || forcedStandIn) && roleOptions.standInInstructions[rawStep.id]
          ? {
              ...rawStep,
              instruction: roleOptions.standInInstructions[rawStep.id],
              helpText: undefined,
              // The old "why this matters" describes the real action, which contradicts the stand-in text above it.
              expectedOutcome: undefined,
              ...(completionOverride
                ? { completionCondition: completionOverride, requiresNextClick: true }
                : { type: "info" as const, completionCondition: null }),
            }
          : rawStep;
      const clickTargetOverride = roleOptions?.clickTargetOverrides?.[rawStep.id];
      const instructionOverride =
        step === rawStep ? roleOptions?.instructionOverrides?.[rawStep.id] : undefined;
      return {
        ...step,
        ...(instructionOverride ? { instruction: instructionOverride } : {}),
        target: fillPlaceholders(step.target, placeholders),
        ...(clickTargetOverride
          ? { clickTarget: fillPlaceholders(clickTargetOverride, placeholders) }
          : step.clickTarget
            ? { clickTarget: fillPlaceholders(step.clickTarget, placeholders) }
            : {}),
        ...(step.path ? { path: fillPlaceholders(step.path, placeholders) } : {}),
        completionCondition: fillCondition(step.completionCondition, placeholders),
      };
    }),
  };
}

export function practiceUserRoles(rights: {
  mayApprove: boolean;
  mayApproveFinal: boolean;
  mayPay: boolean;
  mayViewCommission: boolean;
}): string[] {
  return [
    rights.mayApprove && "approver",
    rights.mayApproveFinal && "finalApprover",
    rights.mayPay && "payer",
    rights.mayViewCommission && "commissionViewer",
  ].filter((heldRole): heldRole is string => Boolean(heldRole));
}

export function resolvedStepPath(path: string | null | undefined): string | null {
  if (!path || path.includes("{")) return null;
  return path;
}

// stepPath may be a pipe-separated list, since a step's target can legitimately span more than one route.
export function isOnStepPath(pathname: string, stepPath: string | null): boolean {
  return stepPath !== null && stepPath.split("|").includes(pathname);
}

// The first listed alternative is the one navigated to when the learner isn't on any of them.
export function primaryStepPath(stepPath: string | null): string | null {
  return stepPath === null ? null : stepPath.split("|")[0];
}
