import { forwardRef, useId, useState, type ComponentProps } from "react";
import { FieldErrorText } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  amountProblem,
  amountProblemMessageKey,
  parseAmountText,
  type AmountKind,
  type AmountLimits,
} from "@/lib/data/amount-problem";
import {
  dropsNumberSeparator,
  isAmbiguousThousands,
  sanitizeDigitsEdit,
} from "@/lib/data/decimal-input";
import { formatEUR } from "@/lib/data/format";
import { useTranslation } from "@/lib/i18n";

type AmountInputProps = Omit<
  ComponentProps<typeof Input>,
  "value" | "onChange" | "inputMode" | "type"
> & {
  kind?: AmountKind;
  value: string;
  onValueChange: (value: string) => void;
  limits?: AmountLimits;
  hideProblem?: boolean;
};

const AmountInput = forwardRef<HTMLInputElement, AmountInputProps>(
  (
    {
      kind = "money",
      value,
      onValueChange,
      limits,
      hideProblem = false,
      className,
      "aria-invalid": ariaInvalid,
      ...props
    },
    ref,
  ) => {
    const { t } = useTranslation();
    const messageId = useId();
    const [separatorDropped, setSeparatorDropped] = useState(false);
    const problem = amountProblem(kind, value, limits);
    const problemText = problem ? t(amountProblemMessageKey(kind, problem)) : undefined;
    const droppedSeparatorText = separatorDropped
      ? t(amountProblemMessageKey(kind, "notWholeNumber"))
      : undefined;
    const shownText = (hideProblem ? undefined : problemText) ?? droppedSeparatorText;
    const showsEcho = kind === "money" && !problem && isAmbiguousThousands(value);
    const echoAmount = showsEcho ? parseAmountText(kind, value) : null;
    const hasMessage = !!shownText || echoAmount !== null;

    return (
      <div className="space-y-1">
        <Input
          ref={ref}
          inputMode={kind === "integer" ? "numeric" : "decimal"}
          value={value}
          aria-invalid={ariaInvalid ?? !!problem}
          aria-describedby={hasMessage ? messageId : undefined}
          className={className}
          onChange={(event) => {
            const field = event.target;
            if (kind === "integer") {
              const droppedSeparator = dropsNumberSeparator(field.value);
              setSeparatorDropped(
                (previous) => droppedSeparator || (previous && field.value.length > value.length),
              );
              const edit = sanitizeDigitsEdit(
                field.value,
                field.selectionStart ?? field.value.length,
              );
              if (edit.text !== field.value) {
                field.value = edit.text;
                field.setSelectionRange(edit.caret, edit.caret);
              }
            }
            onValueChange(field.value);
          }}
          {...props}
          onBlur={(event) => {
            setSeparatorDropped(false);
            props.onBlur?.(event);
          }}
        />
        <div id={messageId}>
          <FieldErrorText text={shownText} />
          {echoAmount !== null && (
            <p className="text-xs text-muted-foreground">
              {t("amountField.understoodAs", { amount: formatEUR(echoAmount) })}
            </p>
          )}
        </div>
      </div>
    );
  },
);
AmountInput.displayName = "AmountInput";

export { AmountInput };
export type { AmountInputProps };
