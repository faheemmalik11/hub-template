import * as React from "react";

import { cn } from "@/lib/utils";
import { useFieldId } from "@/components/ui/feld-context";

const DEFAULT_TEXTAREA_MAX_LENGTH = 2000;

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(
  ({ className, id, maxLength, ...props }, ref) => {
    // Inside a Feld this carries the id the sibling Label points at. An explicit id still wins.
    const fieldId = useFieldId();
    return (
      <textarea
        id={id ?? fieldId ?? undefined}
        maxLength={maxLength ?? DEFAULT_TEXTAREA_MAX_LENGTH}
        className={cn(
          "flex min-h-[60px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-base placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 md:text-sm aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive/30",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Textarea.displayName = "Textarea";

export { Textarea };
