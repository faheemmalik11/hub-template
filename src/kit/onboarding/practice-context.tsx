import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const STORAGE_KEY = "onboarding-practice-task-id";

export interface OnboardingExpectedChoice {
  target: string;
  label: string;
}

interface OnboardingPracticeContextValue {
  activeTaskId: string | null;
  startTask: (taskId: string) => void;
  stopTask: () => void;
  allowedPath: string | null;
  setAllowedPath: (path: string | null) => void;
  expectedChoice: OnboardingExpectedChoice | null;
  setExpectedChoice: (choice: OnboardingExpectedChoice | null) => void;
  /** The current step's `tab`, see `OnboardingStep.tab`. Null when unset, meaning the page should
   *  leave whichever tab is already active alone. */
  currentStepTab: string | null;
  setCurrentStepTab: (tab: string | null) => void;
  /** The current step's `id`. A page reads this to close a dialog a past step opened once the
   *  active step moves back to (or past) the step that is meant to open it, since going back
   *  never undoes the dialog's own open state on its own. */
  currentStepId: string | null;
  setCurrentStepId: (stepId: string | null) => void;
}

const OnboardingPracticeContext = createContext<OnboardingPracticeContextValue | null>(null);

function readStoredTaskId(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(STORAGE_KEY);
}

export const readActivePracticeTaskId = readStoredTaskId;

export function OnboardingPracticeProvider({ children }: { children: ReactNode }) {
  const [activeTaskId, setActiveTaskId] = useState<string | null>(readStoredTaskId);
  const [allowedPath, setAllowedPath] = useState<string | null>(null);
  const [expectedChoice, setExpectedChoice] = useState<OnboardingExpectedChoice | null>(null);
  const [currentStepTab, setCurrentStepTab] = useState<string | null>(null);
  const [currentStepId, setCurrentStepId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (activeTaskId) {
      window.sessionStorage.setItem(STORAGE_KEY, activeTaskId);
    } else {
      window.sessionStorage.removeItem(STORAGE_KEY);
    }
  }, [activeTaskId]);

  return (
    <OnboardingPracticeContext.Provider
      value={{
        activeTaskId,
        startTask: setActiveTaskId,
        stopTask: () => {
          setActiveTaskId(null);
          setAllowedPath(null);
          setExpectedChoice(null);
          setCurrentStepTab(null);
          setCurrentStepId(null);
        },
        allowedPath,
        setAllowedPath,
        expectedChoice,
        setExpectedChoice,
        currentStepTab,
        setCurrentStepTab,
        currentStepId,
        setCurrentStepId,
      }}
    >
      {children}
    </OnboardingPracticeContext.Provider>
  );
}

export function useOnboardingPractice(): OnboardingPracticeContextValue {
  const context = useContext(OnboardingPracticeContext);
  if (!context) {
    throw new Error("useOnboardingPractice must be used within OnboardingPracticeProvider");
  }
  return context;
}
