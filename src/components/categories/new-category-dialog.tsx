import { useMemo, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useCreateCostAnalysisCategory, type CostAnalysisCategoryInput } from "@/data";
import { useTranslation } from "@/lib/i18n";
import type { CostAnalysisCategory } from "@/lib/data/types";
import { LEER } from "@/components/assignment/rule-row";
import { errorText } from "@/lib/data/format";

function codeFromName(name: string, taken: Set<string>): string {
  const base =
    name
      .trim()
      .toUpperCase()
      .replace(/Ä/g, "AE")
      .replace(/Ö/g, "OE")
      .replace(/Ü/g, "UE")
      .replace(/ß/g, "SS")
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40) || "KATEGORIE";
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) {
    const candidate = `${base}_${i}`;
    if (!taken.has(candidate)) return candidate;
  }
}

export function NewCategoryDialog({
  categories,
  presetParentId,
  trigger,
  open,
  onOpenChange,
  onCreated,
}: {
  categories: CostAnalysisCategory[];
  presetParentId?: string;
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onCreated?: (category: CostAnalysisCategory) => void;
}) {
  const { t } = useTranslation();
  const [openIntern, setOpenIntern] = useState(false);
  const controlled = open !== undefined;
  const isOpen = controlled ? open : openIntern;
  const setOpen = (next: boolean) => {
    if (!controlled) setOpenIntern(next);
    onOpenChange?.(next);
  };
  const [parentId, setParentId] = useState(presetParentId ?? LEER);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const create = useCreateCostAnalysisCategory();

  const coarseOptions: ComboboxOption[] = useMemo(
    () =>
      categories
        .filter((c) => !c.parent_id && c.is_active)
        .map((c) => ({ value: c.id, label: c.name })),
    [categories],
  );
  const parent = categories.find((c) => c.id === parentId);
  const takenCodes = useMemo(() => new Set(categories.map((c) => c.code)), [categories]);

  function reset() {
    setParentId(presetParentId ?? LEER);
    setName("");
    setNote("");
  }

  function save() {
    const input: CostAnalysisCategoryInput = {
      code: codeFromName(name, takenCodes),
      name: name.trim(),
      name_en: name.trim(),
      parent_id: parentId === LEER ? null : parentId,
      report_block: parent ? parent.report_block : "kosten",
      report_line: parent ? parent.report_line : codeFromName(name, takenCodes).toLowerCase(),
      direction: parent ? parent.direction : "outgoing",
      note: note.trim() === "" ? null : note.trim(),
    };
    if (!input.name) {
      toast.error(t("categories.new.valueMissing"));
      return;
    }
    create.mutate(input, {
      onSuccess: (created) => {
        toast.success(t("categories.toast.created"));
        reset();
        setOpen(false);
        onCreated?.(created);
      },
      onError: (e) => {
        const msg = errorText(e);
        toast.error(
          /duplicate key|bwa_categories_code_uniq/i.test(msg)
            ? t("categories.new.codeAlreadyExists")
            : t("assignmentRules.toast.failed", { error: msg }),
        );
      },
    });
  }

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      {controlled ? null : (
        <DialogTrigger asChild>
          {trigger ??
            (presetParentId ? (
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                title={t("categories.new.subcategory")}
                aria-label={t("categories.new.subcategory")}
              >
                <Plus className="size-4" />
              </Button>
            ) : (
              <Button className="gap-2">
                <Plus className="size-4" /> {t("categories.new.button")}
              </Button>
            ))}
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {presetParentId ? t("categories.new.subcategory") : t("categories.new.title")}
          </DialogTitle>
          <DialogDescription>{t("categories.new.desc")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {presetParentId ? (
            <p className="text-xs text-muted-foreground">
              {t("categories.field.childOf", { name: parent?.name ?? "" })}
            </p>
          ) : (
            <div className="space-y-1.5">
              <Label>{t("categories.field.parent")}</Label>
              <Combobox
                value={parentId === LEER ? null : parentId}
                onValueChange={setParentId}
                options={[
                  { value: LEER, label: t("categories.field.parentNone") },
                  ...coarseOptions,
                ]}
              />
            </div>
          )}
          <div className="space-y-1.5">
            <Label>{t("categories.field.name")}</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>{t("categories.field.note")}</Label>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t("assignmentRules.action.cancel")}
          </Button>
          <Button onClick={save} disabled={create.isPending}>
            {t("categories.new.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
