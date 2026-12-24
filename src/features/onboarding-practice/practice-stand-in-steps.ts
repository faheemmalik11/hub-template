export type StandInAction = "send-for-review" | "approve" | "final-approve" | "pay";

export const STAND_IN_STEPS: Record<string, { role: string; step: StandInAction }> = {
  "send-for-review": { role: "approver", step: "send-for-review" },
  approve: { role: "approver", step: "approve" },
  "final-approve": { role: "finalApprover", step: "final-approve" },
  "match-bank-payment": { role: "payer", step: "pay" },
};

export const INFO_ONLY_STAND_IN_STEP_IDS: readonly string[] = [
  "commission-view-calculation-content",
];
