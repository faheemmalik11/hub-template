import { Link, createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/documents/query-states";
import {
  BUSINESS_LINE_CODE_PATTERN,
  normalizeBusinessLineCode,
  useBusinessLines,
  useCreateBusinessLine,
  usePropertyAssignments,
  useSoftDeleteBusinessLine,
  useUpdateBusinessLine,
  type BusinessLine,
  type BusinessLineInput,
  type VatTreatment,
} from "@/data";
import { useTranslation } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { pageTitle } from "@/config/brand";
import { PERMISSIONS } from "@/config/permissions";
import { errorText } from "@/lib/data/format";

export const Route = createFileRoute("/business-lines/")({
  head: () => ({ meta: [{ title: pageTitle("Business lines") }] }),
  staticData: { titleKey: "businessLines" },
  component: BusinessLinesPage,
});

const VAT_TREATMENTS: VatTreatment[] = ["taxable", "exempt", "mixed"];

const EMPTY_INPUT: BusinessLineInput = {
  code: "",
  name: "",
  name_en: null,
  vat_treatment: "taxable",
};

function BusinessLinesPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const canWrite = can(PERMISSIONS.masterDataWrite);
  const linesQ = useBusinessLines();
  const assignmentsQ = usePropertyAssignments();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<BusinessLine | "new" | null>(null);
  const [deleting, setDeleting] = useState<BusinessLine | null>(null);

  const propertyCountByLine = useMemo(() => {
    const counts = new Map<string, number>();
    for (const assignment of assignmentsQ.data ?? []) {
      counts.set(assignment.business_line_id, (counts.get(assignment.business_line_id) ?? 0) + 1);
    }
    return counts;
  }, [assignmentsQ.data]);

  const visibleLines = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (linesQ.data ?? []).filter(
      (line) =>
        !needle ||
        line.code.toLowerCase().includes(needle) ||
        line.name.toLowerCase().includes(needle) ||
        (line.name_en ?? "").toLowerCase().includes(needle),
    );
  }, [linesQ.data, search]);

  return (
    <div className="space-y-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{t("businessLines.list.title")}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t("businessLines.list.subtitle")}
          </p>
        </div>
        {canWrite && (
          <Button onClick={() => setEditing("new")}>
            <Plus className="mr-1.5 h-4 w-4" />
            {t("businessLines.list.new")}
          </Button>
        )}
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("businessLines.list.search")}
          className="pl-9"
        />
      </div>

      {linesQ.isLoading ? (
        <TableSkeleton />
      ) : linesQ.error ? (
        <ErrorState error={linesQ.error} onRetry={() => linesQ.refetch()} />
      ) : visibleLines.length === 0 ? (
        <EmptyState title={t("businessLines.list.empty")} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-28">{t("businessLines.columns.code")}</TableHead>
              <TableHead>{t("businessLines.columns.name")}</TableHead>
              <TableHead>{t("businessLines.columns.vat")}</TableHead>
              <TableHead className="text-right">{t("businessLines.columns.properties")}</TableHead>
              {canWrite && <TableHead className="w-24" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleLines.map((line) => (
              <TableRow key={line.id}>
                <TableCell className="font-mono text-sm">
                  <Link
                    to="/business-lines/$code"
                    params={{ code: line.code }}
                    className="underline-offset-2 hover:underline"
                  >
                    {line.code}
                  </Link>
                </TableCell>
                <TableCell>
                  <div>{line.name}</div>
                  {line.name_en && (
                    <div className="text-xs text-muted-foreground">{line.name_en}</div>
                  )}
                </TableCell>
                <TableCell>{t(`businessLines.vat.${line.vat_treatment}`)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {propertyCountByLine.get(line.id) ?? 0}
                </TableCell>
                {canWrite && (
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("businessLines.actions.edit")}
                      onClick={() => setEditing(line)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("businessLines.actions.delete")}
                      onClick={() => setDeleting(line)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {editing && (
        <BusinessLineDialog
          line={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && <DeleteBusinessLineDialog line={deleting} onClose={() => setDeleting(null)} />}
    </div>
  );
}

function BusinessLineDialog({ line, onClose }: { line: BusinessLine | null; onClose: () => void }) {
  const { t } = useTranslation();
  const create = useCreateBusinessLine();
  const update = useUpdateBusinessLine();
  const [input, setInput] = useState<BusinessLineInput>(
    line
      ? {
          code: line.code,
          name: line.name,
          name_en: line.name_en,
          vat_treatment: line.vat_treatment,
        }
      : EMPTY_INPUT,
  );
  const pending = create.isPending || update.isPending;
  const codeIsValid = BUSINESS_LINE_CODE_PATTERN.test(normalizeBusinessLineCode(input.code));
  const canSave = codeIsValid && input.name.trim() !== "" && !pending;

  async function save() {
    try {
      if (line) {
        await update.mutateAsync({ id: line.id, previousCode: line.code, input });
      } else {
        await create.mutateAsync(input);
      }
      toast.success(t("businessLines.dialog.saved"));
      onClose();
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t(line ? "businessLines.dialog.editTitle" : "businessLines.dialog.newTitle")}
          </DialogTitle>
          <DialogDescription>{t("businessLines.dialog.description")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="business-line-code">{t("businessLines.dialog.code")}</Label>
            <Input
              id="business-line-code"
              value={input.code}
              maxLength={8}
              onChange={(event) => setInput({ ...input, code: event.target.value.toUpperCase() })}
            />
            {input.code !== "" && !codeIsValid && (
              <p className="text-xs text-destructive">{t("businessLines.dialog.codeRule")}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="business-line-name">{t("businessLines.dialog.name")}</Label>
            <Input
              id="business-line-name"
              value={input.name}
              onChange={(event) => setInput({ ...input, name: event.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="business-line-name-en">{t("businessLines.dialog.nameEn")}</Label>
            <Input
              id="business-line-name-en"
              value={input.name_en ?? ""}
              onChange={(event) => setInput({ ...input, name_en: event.target.value || null })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t("businessLines.dialog.vat")}</Label>
            <Select
              value={input.vat_treatment}
              onValueChange={(value) =>
                setInput({ ...input, vat_treatment: value as VatTreatment })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VAT_TREATMENTS.map((treatment) => (
                  <SelectItem key={treatment} value={treatment}>
                    {t(`businessLines.vat.${treatment}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("businessLines.actions.cancel")}
          </Button>
          <Button onClick={save} disabled={!canSave}>
            {pending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {t("businessLines.actions.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteBusinessLineDialog({ line, onClose }: { line: BusinessLine; onClose: () => void }) {
  const { t } = useTranslation();
  const remove = useSoftDeleteBusinessLine();
  const [reason, setReason] = useState("");

  async function confirm() {
    try {
      await remove.mutateAsync({ id: line.id, reason });
      toast.success(t("businessLines.delete.done"));
      onClose();
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("businessLines.delete.title", { code: line.code })}</DialogTitle>
          <DialogDescription>{t("businessLines.delete.description")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="business-line-delete-reason">{t("businessLines.delete.reason")}</Label>
          <Textarea
            id="business-line-delete-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("businessLines.actions.cancel")}
          </Button>
          <Button
            variant="destructive"
            onClick={confirm}
            disabled={reason.trim() === "" || remove.isPending}
          >
            {remove.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {t("businessLines.actions.delete")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
