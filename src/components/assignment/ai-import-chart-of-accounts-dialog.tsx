// The only way to import a chart of accounts now — the old manual textarea import was removed.
import { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { AlertTriangle, FileText, Loader2, Sparkles, UploadCloud } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { MultiCombobox, type MultiComboboxOption } from "@/components/ui/multi-combobox";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  ChartImportYearError,
  useExtractChartOfAccounts,
  useImportChartOfAccountsByYear,
  useImportCostAnalysisAccountMapping,
} from "@/data";
import type { CostAnalysisAccountMappingRow } from "@/data";
import { useTranslation } from "@/lib/i18n";
import type { CostAnalysisCategory, Company } from "@/lib/data/types";
import { CHART_OF_ACCOUNTS_FILE_MIME } from "@/lib/api/chart-of-accounts-extraction-shared";
import { errorText } from "@/lib/data/format";

const MAX_BYTES = 15 * 1024 * 1024;
const ALLOWED = [".pdf", ".jpg", ".jpeg", ".png", ".csv", ".xlsx", ".xls"];

type Phase = "drop" | "analyzing" | "preview" | "error";

interface PreviewRow {
  account: string;
  description: string | null;
  categoryId: string | null;
}

function guessMimeFromName(name: string): string {
  const n = name.toLowerCase();
  if (n.endsWith(".pdf")) return "application/pdf";
  if (n.endsWith(".png")) return "image/png";
  if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
  return "";
}

async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

// Converted to CSV text, not parsed further: the AI interprets the columns, so a richer structured parse buys nothing.
function xlsxToCsvText(buffer: ArrayBuffer): string {
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error("Die Excel-Datei enthält keine Tabellenblätter.");
  return XLSX.utils.sheet_to_csv(workbook.Sheets[sheetName]);
}

export function AiImportChartOfAccountsDialog({
  companies,
  categories,
  defaultCompanyId,
  fiscalYearChoices,
}: {
  companies: Company[];
  categories: CostAnalysisCategory[];
  defaultCompanyId?: string | null;
  fiscalYearChoices?: { options: MultiComboboxOption[]; defaultYear: number };
}) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [phase, setPhase] = useState<Phase>("drop");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filename, setFilename] = useState<string | null>(null);
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [companyId, setCompanyId] = useState<string | null>(defaultCompanyId ?? null);
  const [years, setYears] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const extract = useExtractChartOfAccounts();
  const importMutation = useImportCostAnalysisAccountMapping();
  const importByYear = useImportChartOfAccountsByYear();

  function reset() {
    setPhase("drop");
    setDragOver(false);
    setErrorMsg(null);
    setFilename(null);
    setRows([]);
  }

  async function onFilePicked(picked: File) {
    if (picked.size > MAX_BYTES) {
      toast.error(t("chartOfAccounts.aiImport.toast.tooLarge"));
      return;
    }
    const name = picked.name.toLowerCase();
    setFilename(picked.name);
    setPhase("analyzing");

    try {
      let args: Parameters<typeof extract.mutate>[0];
      if (name.endsWith(".csv")) {
        args = { mode: "text", filename: picked.name, textContent: await picked.text() };
      } else if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
        const csvText = xlsxToCsvText(await picked.arrayBuffer());
        args = { mode: "text", filename: picked.name, textContent: csvText };
      } else {
        const mime = guessMimeFromName(picked.name);
        if (!(CHART_OF_ACCOUNTS_FILE_MIME as readonly string[]).includes(mime)) {
          toast.error(t("chartOfAccounts.aiImport.toast.invalidType"));
          setPhase("drop");
          return;
        }
        args = {
          mode: "file",
          filename: picked.name,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          mime: mime as any,
          fileBase64: await fileToBase64(picked),
        };
      }

      extract.mutate(args, {
        onSuccess: (result) => {
          if (result.rows.length === 0) {
            setErrorMsg(t("chartOfAccounts.aiImport.toast.noAccounts"));
            setPhase("error");
            return;
          }
          setRows(
            result.rows.map((r) => ({
              account: r.account,
              description: r.description,
              categoryId: r.matchedCategoryId,
            })),
          );
          setPhase("preview");
        },
        onError: (err) => {
          toast.error(
            t("chartOfAccounts.aiImport.toast.analysisFailed", {
              error: errorText(err),
            }),
          );
          setPhase("drop");
        },
      });
    } catch (e) {
      toast.error(errorText(e));
      setPhase("drop");
    }
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    const picked = e.dataTransfer.files?.[0];
    if (picked) void onFilePicked(picked);
  }

  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const recognized = rows.filter((r) => r.categoryId);
  const canUpload = !!companyId && (!fiscalYearChoices || years.length > 0);

  async function save() {
    if (!companyId) return;
    const payload: CostAnalysisAccountMappingRow[] = recognized.map((r) => ({
      account_number: r.account,
      category_id: r.categoryId!,
      direction: categoryById.get(r.categoryId!)!.direction,
      note: r.description ?? null,
    }));

    setSaving(true);
    try {
      if (fiscalYearChoices) {
        await importByYear.mutateAsync({
          companyId,
          fiscalYears: years.map(Number).sort((a, b) => a - b),
          rows: payload,
        });
      } else {
        await importMutation.mutateAsync({ companyId, rows: payload });
      }
      toast.success(t("chartOfAccounts.aiImport.toast.imported", { count: payload.length }));
      setOpen(false);
      reset();
    } catch (e) {
      toast.error(
        e instanceof ChartImportYearError
          ? t("chartOfAccounts.aiImport.yearFailed", {
              year: e.fiscalYear,
              error: errorText(e.reason),
            })
          : t("chartOfAccounts.aiImport.toast.importFailed", { error: errorText(e) }),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          // Re-seeds on every open: the dialog doesn't remount, so a stale value would otherwise carry over.
          setCompanyId(defaultCompanyId ?? null);
          setYears(fiscalYearChoices ? [String(fiscalYearChoices.defaultYear)] : []);
        } else {
          reset();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2">
          <Sparkles className="size-4" /> {t("chartOfAccounts.aiImport.button")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("chartOfAccounts.aiImport.title")}</DialogTitle>
          <DialogDescription>{t("chartOfAccounts.aiImport.desc")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <Label>{t("chartOfAccounts.company")}</Label>
          <Combobox
            value={companyId}
            onValueChange={setCompanyId}
            options={companies.map((g) => ({
              value: g.id,
              label: `${g.code} · ${g.name}`,
              keywords: g.name,
            }))}
          />
        </div>

        {fiscalYearChoices && (
          <div className="space-y-1.5">
            <Label>{t("chartOfAccounts.aiImport.years")}</Label>
            <MultiCombobox
              values={years}
              onValuesChange={setYears}
              options={fiscalYearChoices.options}
              placeholder={t("chartOfAccounts.aiImport.yearsPlaceholder")}
            />
          </div>
        )}

        {phase === "drop" && (
          <div
            onDragOver={(e) => {
              if (!canUpload) return;
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={canUpload ? handleDrop : undefined}
            className={cn(
              "flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-colors",
              !canUpload && "cursor-not-allowed opacity-50",
              dragOver
                ? "border-brand bg-brand-wash"
                : "border-border bg-muted/30 hover:border-brand-soft",
            )}
          >
            <span
              className={cn(
                "grid size-14 place-items-center rounded-full transition-colors",
                dragOver ? "bg-brand text-primary-foreground" : "bg-brand-wash text-brand-dark",
              )}
            >
              <UploadCloud className="size-7" />
            </span>
            <div>
              <p className="text-sm font-medium text-foreground">
                {!canUpload
                  ? t(
                      companyId
                        ? "chartOfAccounts.aiImport.yearsMissing"
                        : "chartOfAccounts.aiImport.selectionMissing",
                    )
                  : dragOver
                    ? t("chartOfAccounts.aiImport.dropRelease")
                    : t("chartOfAccounts.aiImport.dropHint")}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("chartOfAccounts.aiImport.fileTypes")}
              </p>
            </div>
            <Button
              variant="outline"
              className="mt-1"
              disabled={!canUpload}
              onClick={() => inputRef.current?.click()}
            >
              {t("chartOfAccounts.aiImport.chooseFile")}
            </Button>
            <input
              ref={inputRef}
              type="file"
              accept={ALLOWED.join(",")}
              className="hidden"
              disabled={!canUpload}
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) void onFilePicked(picked);
                e.target.value = "";
              }}
            />
          </div>
        )}

        {phase === "analyzing" && (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card px-6 py-14 text-center">
            <Loader2 className="size-8 animate-spin text-brand" />
            <p className="text-sm font-medium text-foreground">
              {t("chartOfAccounts.aiImport.analyzing")}
            </p>
            <p className="text-xs text-muted-foreground">{filename}</p>
          </div>
        )}

        {phase === "error" && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 px-6 py-10 text-center">
            <AlertTriangle className="mx-auto size-8 text-destructive" />
            <p className="mt-3 text-sm font-medium text-foreground">
              {t("chartOfAccounts.aiImport.error.title")}
            </p>
            {errorMsg && <p className="mt-1 text-sm text-muted-foreground">{errorMsg}</p>}
            <Button variant="outline" className="mt-5" onClick={reset}>
              {t("chartOfAccounts.aiImport.error.differentFile")}
            </Button>
          </div>
        )}

        {phase === "preview" && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
              <FileText className="size-4 shrink-0" />
              <span className="truncate">{filename}</span>
            </div>
            <p className="text-sm font-medium text-foreground">
              {t("chartOfAccounts.aiImport.preview", {
                recognized: recognized.length,
                total: rows.length,
              })}
            </p>
            <div className="rounded-lg border border-border overflow-hidden">
              <Table containerClassName="max-h-96">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("chartOfAccounts.col.account")}</TableHead>
                    <TableHead>{t("chartOfAccounts.col.note")}</TableHead>
                    <TableHead>{t("chartOfAccounts.col.category")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r, i) => (
                    <TableRow key={`${r.account}-${i}`}>
                      <TableCell className="font-mono text-sm">{r.account}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {r.description}
                      </TableCell>
                      <TableCell>
                        <Combobox
                          value={r.categoryId}
                          onValueChange={(v) =>
                            setRows((prev) =>
                              prev.map((row, idx) => (idx === i ? { ...row, categoryId: v } : row)),
                            )
                          }
                          options={categories.map((c) => ({
                            value: c.id,
                            label: c.name,
                            keywords: c.code,
                          }))}
                          placeholder={t("chartOfAccounts.aiImport.noCategory")}
                          className="min-w-48"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {phase === "preview" && (
          <DialogFooter>
            <Button variant="ghost" onClick={reset}>
              {t("chartOfAccounts.aiImport.cancel")}
            </Button>
            <Button onClick={save} disabled={recognized.length === 0 || saving || !canUpload}>
              {saving
                ? t("chartOfAccounts.aiImport.saving")
                : t("chartOfAccounts.aiImport.saveConfirm", { count: recognized.length })}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
