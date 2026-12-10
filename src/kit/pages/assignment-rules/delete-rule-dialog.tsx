import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../../ui/alert-dialog";
import { Input } from "../../ui/input";
import { Label } from "../../ui/label";
import type { AssignmentRulesLabels } from "./labels";

export function DeleteRuleDialog({
  open,
  onOpenChange,
  labels,
  isDeleting,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  labels: AssignmentRulesLabels;
  isDeleting?: boolean;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setReason("");
        onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{labels.remove.title}</AlertDialogTitle>
          <AlertDialogDescription>{labels.remove.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="assignment-delete-reason">{labels.remove.reason}</Label>
          <Input
            id="assignment-delete-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={labels.remove.reasonPlaceholder}
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>{labels.remove.cancel}</AlertDialogCancel>
          <AlertDialogAction
            disabled={!reason.trim() || isDeleting}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={(event) => {
              event.preventDefault();
              onConfirm(reason.trim());
            }}
          >
            {isDeleting ? labels.remove.deleting : labels.remove.confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
