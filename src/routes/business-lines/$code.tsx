import { Link, createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowLeft, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/documents/query-states";
import {
  useBusinessLines,
  useCompanies,
  useProperties,
  usePropertyAssignments,
  useSavePropertyAssignment,
  useSoftDeletePropertyAssignment,
  type BusinessLine,
  type PropertyAssignment,
} from "@/data";
import { useTranslation } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { pageTitle } from "@/config/brand";
import { PERMISSIONS } from "@/config/permissions";
import { errorText } from "@/lib/data/format";

export const Route = createFileRoute("/business-lines/$code")({
  head: () => ({ meta: [{ title: pageTitle("Business line") }] }),
  staticData: { titleKey: "businessLines" },
  component: BusinessLineDetailPage,
});

const NOTHING_PICKED = "__none";

function BusinessLineDetailPage() {
  const { code } = Route.useParams();
  const { t } = useTranslation();
  const { can } = useAuth();
  const canWrite = can(PERMISSIONS.masterDataWrite);
  const linesQ = useBusinessLines();
  const assignmentsQ = usePropertyAssignments();
  const propertiesQ = useProperties();
  const companiesQ = useCompanies();
  const [editing, setEditing] = useState<PropertyAssignment | "new" | null>(null);
  const [removing, setRemoving] = useState<PropertyAssignment | null>(null);

  const line = (linesQ.data ?? []).find((candidate) => candidate.code === code);
  const propertyById = useMemo(
    () => new Map((propertiesQ.data ?? []).map((property) => [property.id, property])),
    [propertiesQ.data],
  );
  const companyById = useMemo(
    () => new Map((companiesQ.data ?? []).map((company) => [company.id, company])),
    [companiesQ.data],
  );
  const lineAssignments = useMemo(
    () =>
      (assignmentsQ.data ?? [])
        .filter((assignment) => assignment.business_line_id === line?.id)
        .sort((a, b) =>
          (propertyById.get(a.property_id)?.code ?? "").localeCompare(
            propertyById.get(b.property_id)?.code ?? "",
          ),
        ),
    [assignmentsQ.data, line?.id, propertyById],
  );

  const isLoading = linesQ.isLoading || assignmentsQ.isLoading;

  return (
    <div className="space-y-5 p-6">
      <Link
        to="/business-lines"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("businessLines.detail.back")}
      </Link>

      {isLoading ? (
        <TableSkeleton />
      ) : linesQ.error || assignmentsQ.error ? (
        <ErrorState
          error={linesQ.error ?? assignmentsQ.error}
          onRetry={() => {
            void linesQ.refetch();
            void assignmentsQ.refetch();
          }}
        />
      ) : !line ? (
        <EmptyState title={t("businessLines.detail.notFound")} />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold">
                <span className="font-mono">{line.code}</span> · {line.name}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {t(`businessLines.vat.${line.vat_treatment}`)}
              </p>
              <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                {t("businessLines.detail.subtitle")}
              </p>
            </div>
            {canWrite && (
              <Button onClick={() => setEditing("new")}>
                <Plus className="mr-1.5 h-4 w-4" />
                {t("businessLines.detail.add")}
              </Button>
            )}
          </div>

          {lineAssignments.length === 0 ? (
            <EmptyState title={t("businessLines.detail.empty")} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("businessLines.detail.property")}</TableHead>
                  <TableHead>{t("businessLines.detail.company")}</TableHead>
                  <TableHead>{t("businessLines.detail.note")}</TableHead>
                  {canWrite && <TableHead className="w-24" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {lineAssignments.map((assignment) => {
                  const property = propertyById.get(assignment.property_id);
                  const company = companyById.get(assignment.company_id);
                  return (
                    <TableRow key={assignment.id}>
                      <TableCell>
                        {property ? (
                          <Link
                            to="/properties/$code"
                            params={{ code: property.code }}
                            className="hover:underline"
                          >
                            {property.name ? `${property.code} · ${property.name}` : property.code}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>{company ? `${company.code} · ${company.name}` : "—"}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {assignment.note ?? ""}
                      </TableCell>
                      {canWrite && (
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={t("businessLines.actions.edit")}
                            onClick={() => setEditing(assignment)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={t("businessLines.actions.delete")}
                            onClick={() => setRemoving(assignment)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}

          {editing && (
            <AssignmentDialog
              line={line}
              assignment={editing === "new" ? null : editing}
              onClose={() => setEditing(null)}
            />
          )}
          {removing && (
            <RemoveAssignmentDialog assignment={removing} onClose={() => setRemoving(null)} />
          )}
        </>
      )}
    </div>
  );
}

function AssignmentDialog({
  line,
  assignment,
  onClose,
}: {
  line: BusinessLine;
  assignment: PropertyAssignment | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const propertiesQ = useProperties();
  const companiesQ = useCompanies();
  const assignmentsQ = usePropertyAssignments();
  const save = useSavePropertyAssignment();
  const [propertyId, setPropertyId] = useState(assignment?.property_id ?? NOTHING_PICKED);
  const [companyId, setCompanyId] = useState(assignment?.company_id ?? NOTHING_PICKED);
  const [note, setNote] = useState(assignment?.note ?? "");

  const clashingAssignment = (assignmentsQ.data ?? []).find(
    (other) =>
      other.business_line_id === line.id &&
      other.property_id === propertyId &&
      other.id !== assignment?.id,
  );
  const canSave =
    propertyId !== NOTHING_PICKED &&
    companyId !== NOTHING_PICKED &&
    !clashingAssignment &&
    !save.isPending;

  async function submit() {
    try {
      await save.mutateAsync({
        id: assignment?.id ?? null,
        input: { property_id: propertyId, business_line_id: line.id, company_id: companyId, note },
      });
      toast.success(t("businessLines.detail.saved"));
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
            {t(assignment ? "businessLines.detail.editTitle" : "businessLines.detail.newTitle")}
          </DialogTitle>
          <DialogDescription>
            {t("businessLines.detail.dialogDescription", { code: line.code })}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t("businessLines.detail.property")}</Label>
            <Combobox
              value={propertyId}
              onValueChange={setPropertyId}
              options={[
                { value: NOTHING_PICKED, label: t("businessLines.detail.pickProperty") },
                ...(propertiesQ.data ?? [])
                  .filter(
                    (property) => !property.deleted_at || property.id === assignment?.property_id,
                  )
                  .map((property) => ({
                    value: property.id,
                    label: property.name ? `${property.code} · ${property.name}` : property.code,
                  })),
              ]}
            />
            {clashingAssignment && (
              <p className="text-xs text-destructive">{t("businessLines.detail.clash")}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label>{t("businessLines.detail.company")}</Label>
            <Combobox
              value={companyId}
              onValueChange={setCompanyId}
              options={[
                { value: NOTHING_PICKED, label: t("businessLines.detail.pickCompany") },
                ...(companiesQ.data ?? []).map((company) => ({
                  value: company.id,
                  label: `${company.code} · ${company.name}`,
                })),
              ]}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="assignment-note">{t("businessLines.detail.note")}</Label>
            <Textarea
              id="assignment-note"
              value={note}
              maxLength={2000}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("businessLines.actions.cancel")}
          </Button>
          <Button onClick={submit} disabled={!canSave}>
            {save.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {t("businessLines.actions.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RemoveAssignmentDialog({
  assignment,
  onClose,
}: {
  assignment: PropertyAssignment;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const remove = useSoftDeletePropertyAssignment();
  const [reason, setReason] = useState("");

  async function confirm() {
    try {
      await remove.mutateAsync({ id: assignment.id, reason });
      toast.success(t("businessLines.detail.removed"));
      onClose();
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("businessLines.detail.removeTitle")}</DialogTitle>
          <DialogDescription>{t("businessLines.detail.removeDescription")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="assignment-remove-reason">{t("businessLines.delete.reason")}</Label>
          <Textarea
            id="assignment-remove-reason"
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
