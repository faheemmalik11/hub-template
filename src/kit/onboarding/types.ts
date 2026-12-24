export interface OnboardingEvent {
  type: string;
  recordId: string;
  data?: Record<string, unknown>;
  at: number;
}

export type OnboardingEventInput = Omit<OnboardingEvent, "at">;

export type OnboardingEventHandler = (event: OnboardingEvent) => void;

export interface OnboardingCompletionCondition {
  eventType: string;
  recordId?: string;
  data?: Record<string, unknown>;
}

export type OnboardingStepType =
  "upload" | "check" | "match" | "confirm" | "approve" | "handover" | "info";

export interface OnboardingDeviationQuestion {
  prompt: string;
  allowFreeText: boolean;
}

export interface OnboardingStep {
  id: string;
  type: OnboardingStepType;
  instruction: string;
  target: string;
  clickTarget?: string;
  completionCondition: OnboardingCompletionCondition | null;
  group?: string;
  helpText?: string;
  targetInstructions?: Record<string, string>;
  expectedOutcome?: string;
  deviationQuestion?: OnboardingDeviationQuestion;
  path?: string;
  pageLabel?: string;
  placement?: "top" | "bottom" | "left" | "right";
  irreversible?: boolean;
  requiresNextClick?: boolean;
  reloadResumesAtStepId?: string;
  role?: string;
  sampleFileUrl?: string;
  sampleFileName?: string;
  /** Shown label only — the actual filename (download, drag, upload) stays sampleFileName. */
  sampleFileDisplayName?: string;
  sampleFileDropPath?: string;
  /**
   * The one option label this step's picker must end up on. A page reads this through
   * `useOnboardingPractice()` to disable every other option in that same control, so a learner
   * can still see what else exists but can't pick the wrong one. Unset everywhere else, so it
   * changes nothing outside the steps that set it.
   */
  expectedChoiceLabel?: string;
  /**
   * The page's own tab key this step's target lives on, for a page whose tabs are plain component
   * state rather than part of `path`. A page reads this through `useOnboardingPractice()` and
   * switches to it on every step change, forward or back, so the spotlighted target is always on
   * the tab that is actually showing. Left unset for a step whose target works the same regardless
   * of which tab is active (a header action, say), so arriving at or leaving that step never forces
   * an unrelated tab switch.
   */
  tab?: string;
}

export interface OnboardingTask {
  id: string;
  title: string;
  goal: string;
  roles: string[];
  steps: OnboardingStep[];
}

export type OnboardingStepStatus = "pending" | "active" | "done";
