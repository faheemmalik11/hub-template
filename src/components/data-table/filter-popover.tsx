import { forwardRef, useRef, useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { PeriodPicker } from "@/components/data-table/period-picker";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTranslation } from "@/lib/i18n";
import { countActiveFilters, type FilterField } from "@/components/data-table/filter-fields";

const FilterTriggerButton = forwardRef<
  HTMLButtonElement,
  { label: string; count: number } & React.ButtonHTMLAttributes<HTMLButtonElement>
>(({ label, count, className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    className={cn(
      "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-sm transition-colors",
      count > 0
        ? "border-brand bg-brand-wash text-brand-dark"
        : "border-input bg-background text-foreground shadow-sm hover:bg-accent hover:text-accent-foreground",
      className,
    )}
    {...props}
  >
    <SlidersHorizontal className="size-4" />
    {label}
    {count > 0 && (
      <span className="ml-0.5 grid size-5 place-items-center rounded-full bg-brand text-[11px] font-semibold text-primary-foreground">
        {count}
      </span>
    )}
  </button>
));
FilterTriggerButton.displayName = "FilterTriggerButton";

function FilterFields({ fields }: { fields: FilterField[] }) {
  return (
    <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
      {fields.map((f) => (
        <div
          key={f.key}
          className={cn("flex flex-col gap-1", f.kind === "toggle" && "sm:col-span-2")}
        >
          <span className="text-xs font-medium text-muted-foreground">
            {f.kind === "toggle" ? (f.fieldLabel ?? f.label) : f.label}
          </span>
          {f.kind === "select" ? (
            <Combobox
              value={f.value}
              onValueChange={f.onChange}
              className="w-full"
              placeholder={f.label}
              ariaLabel={f.label}
              options={f.options}
            />
          ) : f.kind === "zeitraum" ? (
            <PeriodPicker
              value={f.value}
              onValueChange={f.onChange}
              options={f.options}
              customValue={f.customValue}
              fromDate={f.fromDate}
              toDate={f.toDate}
              onRangeApply={f.onRangeApply}
              locale={f.locale}
              rangeLabels={f.rangeLabels}
              backLabel={f.backLabel}
              placeholder={f.placeholder}
              ariaLabel={f.label}
              formatDay={f.formatDay}
              className="w-full"
            />
          ) : (
            <div className="flex h-9 items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-sm">
              <span className="min-w-0">{f.label}</span>
              <Switch checked={f.value} onCheckedChange={f.onChange} aria-label={f.label} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

type DraftValue = string | boolean | { value: string; fromDate: string; toDate: string };
type Draft = Record<string, DraftValue>;

function draftFromFields(fields: FilterField[]): Draft {
  const draft: Draft = {};
  for (const f of fields) {
    draft[f.key] =
      f.kind === "zeitraum" ? { value: f.value, fromDate: f.fromDate, toDate: f.toDate } : f.value;
  }
  return draft;
}

function draftAtDefaults(fields: FilterField[]): Draft {
  const draft: Draft = {};
  for (const f of fields) {
    if (f.kind === "toggle") draft[f.key] = false;
    else if (f.kind === "zeitraum")
      draft[f.key] = { value: f.defaultValue, fromDate: "", toDate: "" };
    else draft[f.key] = f.defaultValue;
  }
  return draft;
}

function withDraft(
  fields: FilterField[],
  draft: Draft,
  setDraft: (next: Draft) => void,
): FilterField[] {
  return fields.map((f) => {
    if (f.kind === "toggle") {
      return {
        ...f,
        value: draft[f.key] as boolean,
        onChange: (v: boolean) => setDraft({ ...draft, [f.key]: v }),
      };
    }
    if (f.kind === "zeitraum") {
      const dv = draft[f.key] as { value: string; fromDate: string; toDate: string };
      return {
        ...f,
        value: dv.value,
        fromDate: dv.fromDate,
        toDate: dv.toDate,
        onChange: (v: string) => setDraft({ ...draft, [f.key]: { ...dv, value: v } }),
        onRangeApply: (fromDate: string, toDate: string) =>
          setDraft({ ...draft, [f.key]: { ...dv, fromDate, toDate } }),
      };
    }
    return {
      ...f,
      value: draft[f.key] as string,
      onChange: (v: string) => setDraft({ ...draft, [f.key]: v }),
    };
  });
}

function commitDraft(fields: FilterField[], draft: Draft): void {
  for (const f of fields) {
    if (f.kind === "toggle") {
      f.onChange(draft[f.key] as boolean);
    } else if (f.kind === "zeitraum") {
      const dv = draft[f.key] as { value: string; fromDate: string; toDate: string };
      f.onChange(dv.value);
      const committingCustomRange = dv.value === f.customValue;
      if (committingCustomRange) f.onRangeApply(dv.fromDate, dv.toDate);
    } else {
      f.onChange(draft[f.key] as string);
    }
  }
}

function draftsEqual(a: Draft, b: Draft): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function FilterPopover({
  fields,
  labels,
  mobileExtra,
  className,
  contentClassName = "w-[420px] max-w-[90vw] p-3",
}: {
  fields: FilterField[];
  labels: { button: string; title: string; reset: string };
  mobileExtra?: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const active = countActiveFilters(fields);

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => draftFromFields(fields));
  const openedWith = useRef(draft);

  function handleOpenChange(next: boolean) {
    if (next) {
      const snapshot = draftFromFields(fields);
      openedWith.current = snapshot;
      setDraft(snapshot);
    }
    setOpen(next);
  }

  function handleReset() {
    setDraft(draftAtDefaults(fields));
  }

  function handleDiscard() {
    setOpen(false);
  }

  function handleApply() {
    commitDraft(fields, draft);
    setOpen(false);
  }

  const dirty = !draftsEqual(draft, openedWith.current);
  const atDefaults = draftsEqual(draft, draftAtDefaults(fields));
  const draftedFields = withDraft(fields, draft, setDraft);

  const trigger = (
    <FilterTriggerButton label={labels.button} count={active} className={className} />
  );

  const footer = (
    <div className="mt-4 flex items-center gap-2 border-t border-border pt-3">
      <Button type="button" variant="ghost" size="sm" onClick={handleReset} disabled={atDefaults}>
        {labels.reset}
      </Button>
      <div className="flex-1" />
      <Button type="button" variant="outline" size="sm" onClick={handleDiscard} disabled={!dirty}>
        {t("common.filterDialog.discard")}
      </Button>
      <Button type="button" size="sm" onClick={handleApply} disabled={!dirty}>
        {t("common.filterDialog.apply")}
      </Button>
    </div>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-xl">
          <SheetHeader>
            <SheetTitle>{labels.title}</SheetTitle>
          </SheetHeader>
          <div className="mt-4">
            <FilterFields fields={draftedFields} />
            {mobileExtra && <div className="mt-4 border-t border-border pt-4">{mobileExtra}</div>}
          </div>
          {footer}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="end" className={contentClassName}>
        <FilterFields fields={draftedFields} />
        {footer}
      </PopoverContent>
    </Popover>
  );
}
