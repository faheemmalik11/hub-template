import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

import { Input } from "../../ui/input";
import { Label } from "../../ui/label";

export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  disabled,
  error,
  showLabel,
  hideLabel,
  maxLength,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  disabled: boolean;
  error: string | null;
  showLabel: string;
  hideLabel: string;
  maxLength?: number;
}) {
  const [isShown, setIsShown] = useState(false);
  const [wasLeft, setWasLeft] = useState(false);
  const shownError = error && (value.length > 0 || wasLeft) ? error : null;

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={isShown ? "text" : "password"}
          autoComplete={autoComplete}
          maxLength={maxLength}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={() => setWasLeft(true)}
          disabled={disabled}
          aria-invalid={!!shownError}
          className="pr-10"
        />
        <button
          type="button"
          onClick={() => setIsShown(!isShown)}
          aria-label={`${isShown ? hideLabel : showLabel}: ${label}`}
          aria-pressed={isShown}
          className="absolute inset-y-0 right-0 grid w-10 cursor-pointer place-items-center text-muted-foreground hover:text-foreground"
        >
          {isShown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {shownError && (
        <p role="alert" className="text-xs text-destructive">
          {shownError}
        </p>
      )}
    </div>
  );
}
