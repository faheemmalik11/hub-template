import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { RequiredStern } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/lib/i18n";
import {
  MAX_AMOUNT_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_QUANTITY_LENGTH,
  MAX_UNIT_LENGTH,
  VAT_RATES,
  isCompleteLine,
  sanitizeAmountInput,
  sanitizeQuantityInput,
  type DraftLine,
  type LineErrors,
} from "./draft-form";

const INVALID_FIELD_CLASS = "border-destructive focus-visible:ring-destructive/30";

export function LineItems({
  lines,
  errors,
  onChange,
  onAdd,
  onRemove,
}: {
  lines: DraftLine[];
  errors: Record<number, LineErrors>;
  onChange: (key: number, patch: Partial<DraftLine>) => void;
  onAdd: () => void;
  onRemove: (key: number) => void;
}) {
  const { t } = useTranslation();
  const lastLineComplete = isCompleteLine(lines[lines.length - 1]);
  const labelClass = "text-xs text-muted-foreground sm:hidden";
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label>{t("outgoingInvoices.newDraft.lines.title")}</Label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1"
          disabled={!lastLineComplete}
          onClick={onAdd}
        >
          <Plus className="size-3.5" /> {t("outgoingInvoices.newDraft.lines.add")}
        </Button>
      </div>
      <div
        aria-hidden
        className="mt-3 hidden grid-cols-12 gap-2 px-[calc(0.75rem+1px)] text-xs text-muted-foreground sm:grid"
      >
        <div className="col-span-4">
          {t("outgoingInvoices.newDraft.lines.description")} <RequiredStern />
        </div>
        <div className="col-span-2">
          {t("outgoingInvoices.newDraft.lines.quantity")} <RequiredStern />
        </div>
        <div className="col-span-1">{t("outgoingInvoices.newDraft.lines.unit")}</div>
        <div className="col-span-2">
          {t("outgoingInvoices.newDraft.lines.unitPrice")} <RequiredStern />
        </div>
        <div className="col-span-2">{t("outgoingInvoices.newDraft.lines.vat")}</div>
      </div>
      <div className="mt-3 space-y-3 sm:mt-1">
        {lines.map((line) => {
          const lineErrors = errors[line.key] ?? {};
          return (
            <div
              key={line.key}
              className="grid grid-cols-12 items-end gap-2 rounded-lg border border-border/60 p-3"
            >
              <div className="col-span-12 space-y-1 sm:col-span-4">
                <Label className={labelClass}>
                  {t("outgoingInvoices.newDraft.lines.description")} <RequiredStern />
                </Label>
                <Input
                  value={line.description}
                  onChange={(event) => onChange(line.key, { description: event.target.value })}
                  placeholder={t("outgoingInvoices.newDraft.lines.descriptionExample")}
                  aria-label={t("outgoingInvoices.newDraft.lines.description")}
                  aria-required
                  aria-invalid={!!lineErrors.description}
                  maxLength={MAX_DESCRIPTION_LENGTH}
                  autoComplete="off"
                  className={cn(lineErrors.description && INVALID_FIELD_CLASS)}
                />
              </div>
              <div className="col-span-4 space-y-1 sm:col-span-2">
                <Label className={labelClass}>
                  {t("outgoingInvoices.newDraft.lines.quantity")} <RequiredStern />
                </Label>
                <Input
                  value={line.quantity}
                  onChange={(event) =>
                    onChange(line.key, { quantity: sanitizeQuantityInput(event.target.value) })
                  }
                  inputMode="decimal"
                  aria-label={t("outgoingInvoices.newDraft.lines.quantity")}
                  aria-required
                  aria-invalid={!!lineErrors.quantity}
                  maxLength={MAX_QUANTITY_LENGTH}
                  autoComplete="off"
                  className={cn(lineErrors.quantity && INVALID_FIELD_CLASS)}
                />
              </div>
              <div className="col-span-4 space-y-1 sm:col-span-1">
                <Label className={labelClass}>{t("outgoingInvoices.newDraft.lines.unit")}</Label>
                <Input
                  value={line.unitName}
                  onChange={(event) => onChange(line.key, { unitName: event.target.value })}
                  aria-label={t("outgoingInvoices.newDraft.lines.unit")}
                  maxLength={MAX_UNIT_LENGTH}
                  autoComplete="off"
                />
              </div>
              <div className="col-span-4 space-y-1 sm:col-span-2">
                <Label className={labelClass}>
                  {t("outgoingInvoices.newDraft.lines.unitPrice")} <RequiredStern />
                </Label>
                <Input
                  value={line.unitPriceNet}
                  onChange={(event) =>
                    onChange(line.key, { unitPriceNet: sanitizeAmountInput(event.target.value) })
                  }
                  placeholder={t("outgoingInvoices.newDraft.lines.unitPriceExample")}
                  inputMode="decimal"
                  aria-label={t("outgoingInvoices.newDraft.lines.unitPrice")}
                  aria-required
                  aria-invalid={!!lineErrors.unitPriceNet}
                  maxLength={MAX_AMOUNT_LENGTH}
                  autoComplete="off"
                  className={cn(lineErrors.unitPriceNet && INVALID_FIELD_CLASS)}
                />
              </div>
              <div className="col-span-8 space-y-1 sm:col-span-2">
                <Label className={labelClass}>{t("outgoingInvoices.newDraft.lines.vat")}</Label>
                <Select
                  value={String(line.vatRate)}
                  onValueChange={(value) => onChange(line.key, { vatRate: Number(value) })}
                >
                  <SelectTrigger aria-label={t("outgoingInvoices.newDraft.lines.vat")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {VAT_RATES.map((rate) => (
                      <SelectItem key={rate} value={String(rate)}>
                        {rate} %
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-4 flex justify-end sm:col-span-1">
                <span
                  title={
                    lines.length <= 1
                      ? t("outgoingInvoices.newDraft.lines.lastStays")
                      : t("outgoingInvoices.newDraft.lines.remove")
                  }
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("outgoingInvoices.newDraft.lines.remove")}
                    disabled={lines.length <= 1}
                    onClick={() => onRemove(line.key)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
