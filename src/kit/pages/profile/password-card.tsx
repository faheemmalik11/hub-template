import { useState } from "react";
import { toast } from "sonner";

import { Button } from "../../ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../ui/card";
import { readableErrorMessage } from "../../components/feedback/query-states";
import { WrongPasswordError, type ProfileAdapter } from "../../adapters/profile";
import type { ProfileLabels } from "./labels";
import { PasswordField } from "./password-field";

/** Current password, new password, and the new one again. */
export function PasswordCard({
  adapter,
  labels,
}: {
  adapter: ProfileAdapter;
  labels: ProfileLabels;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [repeatedPassword, setRepeatedPassword] = useState("");
  const [wrongPassword, setWrongPassword] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const passwordLabels = labels.password;
  const [formVersion, setFormVersion] = useState(0);

  let nextError: string | null = null;
  if (nextPassword.length < adapter.passwordMinLength) {
    nextError = passwordLabels.tooShort(adapter.passwordMinLength);
  } else if (nextPassword === currentPassword) {
    nextError = passwordLabels.sameAsCurrent;
  }
  let repeatError: string | null = null;
  if (!repeatedPassword) repeatError = passwordLabels.repeatRequired;
  else if (repeatedPassword !== nextPassword) repeatError = passwordLabels.doesNotMatch;
  const currentError = currentPassword ? wrongPassword : passwordLabels.currentRequired;
  const canSave = !currentError && !nextError && !repeatError;
  const isTouched = !!(currentPassword || nextPassword || repeatedPassword);

  function discard() {
    setCurrentPassword("");
    setNextPassword("");
    setRepeatedPassword("");
    setWrongPassword(null);
    setFormVersion((version) => version + 1);
  }

  async function changePassword() {
    setIsSaving(true);
    try {
      await adapter.changePassword?.({ currentPassword, newPassword: nextPassword });
      setCurrentPassword("");
      setNextPassword("");
      setRepeatedPassword("");
      setFormVersion((version) => version + 1);
      toast.success(passwordLabels.changed);
    } catch (error) {
      if (error instanceof WrongPasswordError) setWrongPassword(error.message);
      else toast.error(passwordLabels.failed(readableErrorMessage(error, "")));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{passwordLabels.title}</CardTitle>
        <CardDescription>{passwordLabels.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {adapter.changePassword ? (
          <>
            <PasswordField
              maxLength={adapter.passwordMaxLength}
              key={`current-password-${formVersion}`}
              id="current-password"
              label={passwordLabels.current}
              value={currentPassword}
              onChange={(value) => {
                setCurrentPassword(value);
                setWrongPassword(null);
              }}
              autoComplete="current-password"
              disabled={isSaving}
              error={currentError}
              showLabel={passwordLabels.show}
              hideLabel={passwordLabels.hide}
            />
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <PasswordField
                maxLength={adapter.passwordMaxLength}
                key={`new-password-${formVersion}`}
                id="new-password"
                label={passwordLabels.next}
                value={nextPassword}
                onChange={setNextPassword}
                autoComplete="new-password"
                disabled={isSaving}
                error={nextError}
                showLabel={passwordLabels.show}
                hideLabel={passwordLabels.hide}
              />
              <PasswordField
                maxLength={adapter.passwordMaxLength}
                key={`repeat-password-${formVersion}`}
                id="repeat-password"
                label={passwordLabels.repeat}
                value={repeatedPassword}
                onChange={setRepeatedPassword}
                autoComplete="new-password"
                disabled={isSaving}
                error={repeatError}
                showLabel={passwordLabels.show}
                hideLabel={passwordLabels.hide}
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={discard}
                disabled={isSaving || !isTouched}
              >
                {passwordLabels.discard}
              </Button>
              <Button size="sm" onClick={changePassword} disabled={isSaving || !canSave}>
                {isSaving ? passwordLabels.changing : passwordLabels.change}
              </Button>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{passwordLabels.locked}</p>
        )}
      </CardContent>
    </Card>
  );
}
