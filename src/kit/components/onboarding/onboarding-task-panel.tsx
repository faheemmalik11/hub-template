import { Loader2 } from "lucide-react";

import { Button } from "@/kit/ui/button";
import { cn } from "@/kit/lib/class-names";
import { ProgressRing } from "@/kit/components/checklist";

import { findOnboardingTarget } from "./find-onboarding-target";
import {
  englishOnboardingHighlightLabels,
  type OnboardingHighlightLabels,
} from "./onboarding-highlight-labels";
import { OnboardingStepList } from "./onboarding-step-list";
import { SampleFileChip } from "./sample-file-chip";
import type { OnboardingStep, OnboardingStepStatus } from "@/kit/onboarding";
import { resolvedStepPath } from "@/kit/onboarding/resolve-practice-task";
import type { OnboardingTaskRunner } from "./use-onboarding-task-runner";
import { useOnboardingTargetTracking } from "./use-onboarding-target-tracking";

export interface OnboardingTaskPanelLabels {
  nextButton: string;
  resetButton: string;
  finishedTitle: string;
  sampleFileButton?: string;
  closeButton?: string;
}

export interface OnboardingTaskPanelProps {
  runner: OnboardingTaskRunner;
  labels: OnboardingTaskPanelLabels;
  highlightLabels?: OnboardingHighlightLabels;
  roleLabels?: Record<string, string>;
  currentRoleLabel?: string;
  pathname: string;
  onNavigate?: (path: string) => void;
  onClose?: () => void;
  onRestart?: () => void;
  restartPending?: boolean;
  className?: string;
}

export function OnboardingTaskPanel({
  runner,
  labels,
  highlightLabels = englishOnboardingHighlightLabels,
  roleLabels,
  currentRoleLabel,
  pathname,
  onNavigate,
  onClose,
  onRestart,
  restartPending = false,
  className,
}: OnboardingTaskPanelProps) {
  const {
    task,
    currentStep,
    currentStepIndex,
    stepStatuses,
    isFinished,
    showHelp,
    completeInfoStep,
    restart,
  } = runner;
  // Matches the "Step N of total" wording on the spotlight card: the step being worked on right
  // now, not how many are already done -- those read as two different numbers for the same
  // moment (e.g. card says "Step 4 of 16" while this said "3/16") even though both are correct by
  // their own definition.
  const displayStep = Math.min(currentStepIndex + 1, task.steps.length);
  const target = isFinished ? null : currentStep.target;
  const stepPath = isFinished ? null : resolvedStepPath(currentStep.path);
  const { onWrongPage, targetOffScreen } = useOnboardingTargetTracking(target, stepPath, pathname);
  const renderStepExtra = (step: OnboardingStep, _index: number, status: OnboardingStepStatus) => {
    if (status !== "active") return null;
    const sampleFileUrl = step.sampleFileUrl;
    const showSampleFile = Boolean(
      sampleFileUrl &&
      labels.sampleFileButton &&
      (!step.sampleFileDropPath || pathname === step.sampleFileDropPath),
    );
    const showNextButton = step.type === "info" && !onWrongPage && !targetOffScreen;
    if (!showSampleFile && !showNextButton) return null;
    return (
      <>
        {showSampleFile && sampleFileUrl && (
          <SampleFileChip
            label={labels.sampleFileButton!}
            sampleFileUrl={sampleFileUrl}
            sampleFileName={step.sampleFileName}
            displayFileName={step.sampleFileDisplayName}
          />
        )}
        {showNextButton && (
          <div className={showSampleFile ? "mt-2" : undefined}>
            {step.helpText && <p className="mb-2 text-sm text-muted-foreground">{step.helpText}</p>}
            <Button size="sm" onClick={completeInfoStep}>
              {labels.nextButton}
            </Button>
          </div>
        )}
      </>
    );
  };

  return (
    <div
      className={cn(
        "flex w-full max-w-sm flex-col overflow-hidden rounded-2xl border-2 border-[var(--onboarding-accent,var(--primary))] bg-card shadow-2xl ring-4 ring-[var(--onboarding-accent,var(--primary))]/20",
        className,
      )}
    >
      <div className="flex items-center gap-3 bg-[var(--onboarding-accent,var(--primary))] px-4 py-3 text-primary-foreground">
        <div className="relative shrink-0 rounded-full bg-card p-0.5">
          <ProgressRing
            completed={displayStep}
            total={task.steps.length}
            size={44}
            strokeWidth={4}
          />
          <span className="absolute inset-0 grid place-items-center text-[10px] font-bold text-foreground tabular-nums">
            {displayStep}/{task.steps.length}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-primary-foreground">{task.title}</h3>
          <p className="mt-0.5 text-sm text-primary-foreground/80">{task.goal}</p>
          {currentRoleLabel && (
            <p className="mt-1 text-xs font-semibold text-primary-foreground">{currentRoleLabel}</p>
          )}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {isFinished && (
          <div className="rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-700">
            {labels.finishedTitle}
          </div>
        )}
        {!isFinished && onWrongPage && stepPath && (
          <div className="rounded-lg bg-muted/40 p-3">
            <p className="text-sm text-muted-foreground">
              {highlightLabels.goToPage(currentStep.pageLabel ?? stepPath)}
            </p>
            <Button size="sm" className="mt-3" onClick={() => onNavigate?.(stepPath)}>
              {highlightLabels.goToPageButton}
            </Button>
          </div>
        )}
        {!isFinished && !onWrongPage && targetOffScreen && target && (
          <div className="rounded-lg bg-muted/40 p-3">
            <p className="text-sm text-muted-foreground">{highlightLabels.scrollToTarget}</p>
            <Button
              size="sm"
              className="mt-3"
              onClick={() =>
                findOnboardingTarget(target)?.scrollIntoView({
                  behavior: "smooth",
                  block: "center",
                })
              }
            >
              {highlightLabels.scrollToTargetButton}
            </Button>
          </div>
        )}
        {!isFinished &&
          !onWrongPage &&
          !targetOffScreen &&
          currentStep.type !== "info" &&
          showHelp &&
          currentStep.helpText && (
            <div className="rounded-lg bg-muted/40 p-3">
              <p className="text-sm text-muted-foreground">{currentStep.helpText}</p>
            </div>
          )}
        <OnboardingStepList
          steps={task.steps}
          statuses={stepStatuses}
          roleLabels={roleLabels}
          renderStepExtra={renderStepExtra}
        />
      </div>
      <div className="flex shrink-0 gap-2 border-t p-4">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          disabled={restartPending}
          onClick={() => {
            onRestart?.();
            restart();
          }}
        >
          {restartPending && <Loader2 className="size-3.5 animate-spin" />}
          {labels.resetButton}
        </Button>
        {onClose && labels.closeButton && (
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            disabled={restartPending}
            onClick={onClose}
          >
            {labels.closeButton}
          </Button>
        )}
      </div>
    </div>
  );
}
