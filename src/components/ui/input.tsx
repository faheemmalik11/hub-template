import * as React from "react";

import { sanitizeDecimalEdit } from "@/lib/data/decimal-input";
import { cn } from "@/lib/utils";
import { useFieldId } from "@/components/ui/feld-context";

const DEFAULT_INPUT_MAX_LENGTH = 255;
const DEFAULT_NUMBER_MAX_LENGTH = 20;
const NUMBER_INPUT_MODES = new Set(["decimal", "numeric"]);
const TEXT_LIKE_TYPES = new Set([undefined, "text", "search", "email", "tel", "url", "password"]);

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, id, maxLength, inputMode, onChange, ...props }, ref) => {
    const defaultMaxLength = !TEXT_LIKE_TYPES.has(type)
      ? undefined
      : NUMBER_INPUT_MODES.has(inputMode ?? "")
        ? DEFAULT_NUMBER_MAX_LENGTH
        : DEFAULT_INPUT_MAX_LENGTH;
    // Inside a Feld this carries the id the sibling Label points at. An explicit id still wins.
    const fieldId = useFieldId();
    return (
      <input
        id={id ?? fieldId ?? undefined}
        type={type}
        maxLength={maxLength ?? defaultMaxLength}
        inputMode={inputMode}
        className={cn(
          "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-base transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-placeholder focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 md:text-sm aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive/30",
          className,
        )}
        ref={ref}
        {...props}
        onChange={(event) => {
          if (inputMode === "decimal" && type !== "number") {
            const field = event.target;
            const edit = sanitizeDecimalEdit(
              field.value,
              field.selectionStart ?? field.value.length,
            );
            if (edit.text !== field.value) {
              field.value = edit.text;
              field.setSelectionRange(edit.caret, edit.caret);
            }
          }
          onChange?.(event);
        }}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
