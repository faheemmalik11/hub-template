import { Clock } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/kit/ui/dialog";
import { Button } from "@/kit/ui/button";

export interface OnboardingSessionExpiredModalLabels {
  title: string;
  message: string;
  continueButton: string;
  restartButton: string;
}

export interface OnboardingSessionExpiredModalProps {
  open: boolean;
  labels: OnboardingSessionExpiredModalLabels;
  onContinue: () => void;
  onRestart: () => void;
  continuePending: boolean;
}

export function OnboardingSessionExpiredModal({
  open,
  labels,
  onContinue,
  onRestart,
  continuePending,
}: OnboardingSessionExpiredModalProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onContinue();
      }}
    >
      <DialogContent className="z-[65] text-center sm:text-center">
        <DialogHeader className="items-center text-center sm:text-center">
          <Clock className="size-10 text-[var(--onboarding-accent,var(--primary))]" aria-hidden />
          <DialogTitle>{labels.title}</DialogTitle>
          <DialogDescription>{labels.message}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="justify-center sm:justify-center">
          <Button variant="outline" onClick={onRestart} disabled={continuePending}>
            {labels.restartButton}
          </Button>
          <Button onClick={onContinue} disabled={continuePending}>
            {labels.continueButton}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
