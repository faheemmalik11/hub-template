export interface OnboardingHighlightLabels {
  stepCounter: (current: number, total: number) => string;
  waiting: string;
  outcomeTitle: string;
  nextButton: string;
  backButton: string;
  goToPage: (pageLabel: string) => string;
  goToPageButton: string;
  scrollToTarget: string;
  scrollToTargetButton: string;
  sampleFileButton?: string;
  clickBlockedHint: (stepInstruction: string) => string;
}

export const englishOnboardingHighlightLabels: OnboardingHighlightLabels = {
  stepCounter: (current, total) => `Step ${current} of ${total}`,
  waiting: "Do this now",
  outcomeTitle: "What happens next",
  nextButton: "Next",
  backButton: "Back",
  goToPage: (pageLabel) => `This step happens on the ${pageLabel} page.`,
  goToPageButton: "Go there",
  scrollToTarget: "It is further down this page.",
  scrollToTargetButton: "Show me",
  clickBlockedHint: (stepInstruction) => `${stepInstruction} Or use Pause to leave the practice.`,
};
