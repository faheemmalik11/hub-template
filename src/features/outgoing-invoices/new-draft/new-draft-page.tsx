import { Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";

import { ErrorState } from "@/components/documents/query-states";
import { NoAccess } from "@/components/layout/no-access";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import { RequiredStern } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useCompanies,
  useCreateLexofficeDraft,
  useCustomers,
  useLexofficeCompanySettings,
} from "@/data";
import { useFeature } from "@/data/use-feature";
import { PERMISSIONS } from "@/config/permissions";
import { errorText, formatEUR, todayLocal } from "@/lib/data/format";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { LineItems } from "./line-items";
import {
  DEFAULT_PAYMENT_TERM_DAYS,
  draftTotals,
  emptyLine,
  hasNegativeTotal,
  invalidHeaderFields,
  invalidLineFields,
  paymentTermDaysFrom,
  toLineItems,
  type DraftHeader,
  type DraftLine,
  type HeaderErrors,
  type HeaderField,
  type LineErrors,
  type LineField,
} from "./draft-form";

const INVALID_FIELD_CLASS = "border-destructive focus-visible:ring-destructive/30";
const HEADER_FIELDS: HeaderField[] = ["companyId", "customerId", "voucherDate", "paymentTermDays"];
const LINE_FIELDS: LineField[] = ["description", "quantity", "unitPriceNet"];

export function NewDraftPage() {
  const canCreateDraft = useFeature(PERMISSIONS.outgoingInvoicesCreateDraft);
  if (!canCreateDraft) return <NoAccess variant="page" />;
  return <NewDraftForm />;
}

function NewDraftForm() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const companiesQ = useCompanies();
  const settingsQ = useLexofficeCompanySettings();
  const createDraft = useCreateLexofficeDraft();
  const submitting = useRef(false);
  const nextKey = useRef(1);

  const [header, setHeader] = useState<DraftHeader>({
    companyId: "",
    customerId: "",
    voucherDate: todayLocal(),
    paymentTermDays: String(DEFAULT_PAYMENT_TERM_DAYS),
  });
  const [lines, setLines] = useState<DraftLine[]>(() => [
    emptyLine(0, t("outgoingInvoices.newDraft.lines.unitDefault")),
  ]);
  const [headerErrors, setHeaderErrors] = useState<HeaderErrors>({});
  const [lineErrors, setLineErrors] = useState<Record<number, LineErrors>>({});
  const [showTotalError, setShowTotalError] = useState(false);

  const customersQ = useCustomers({ companyId: header.companyId || undefined });
  const customers = customersQ.data ?? [];

  const companyIdsWithKey = useMemo(
    () =>
      new Set(
        (settingsQ.data ?? [])
          .filter((row) => row.is_enabled && row.key_saved_at)
          .map((row) => row.company_id),
      ),
    [settingsQ.data],
  );
  const companyOptions = useMemo(
    () =>
      (companiesQ.data ?? []).map((company) => {
        const blocked = !settingsQ.isPending && !companyIdsWithKey.has(company.id);
        return {
          value: company.id,
          label: `${company.code} · ${company.name}`,
          keywords: company.name,
          disabled: blocked,
          hint: blocked ? t("outgoingInvoices.newDraft.field.companyWithoutKey") : undefined,
        };
      }),
    [companiesQ.data, settingsQ.isPending, companyIdsWithKey, t],
  );
  const noCompanyHasKey =
    !companiesQ.isPending &&
    !settingsQ.isPending &&
    !settingsQ.isError &&
    companyIdsWithKey.size === 0;

  const totals = useMemo(() => draftTotals(lines), [lines]);
  const negativeTotal = hasNegativeTotal(lines);

  const errorMessages = [
    ...HEADER_FIELDS.filter((field) => headerErrors[field]).map((field) => ({
      id: field,
      text: t(`outgoingInvoices.newDraft.validation.${field}`),
    })),
    ...lines.flatMap((line, index) =>
      LINE_FIELDS.filter((field) => lineErrors[line.key]?.[field]).map((field) => ({
        id: `${line.key}-${field}`,
        text: t(
          `outgoingInvoices.newDraft.validation.${field === "unitPriceNet" ? "unitPrice" : field}`,
          { row: index + 1 },
        ),
      })),
    ),
    ...(showTotalError && negativeTotal
      ? [{ id: "negativeTotal", text: t("outgoingInvoices.newDraft.validation.negativeTotal") }]
      : []),
  ];

  function changeHeader(patch: Partial<DraftHeader>) {
    setHeader((previous) => ({ ...previous, ...patch }));
    setHeaderErrors((previous) => {
      const next = { ...previous };
      for (const field of Object.keys(patch) as HeaderField[]) delete next[field];
      return next;
    });
  }

  function changeCompany(companyId: string) {
    changeHeader({ companyId, customerId: "" });
  }

  function changeLine(key: number, patch: Partial<DraftLine>) {
    const current = lines.find((line) => line.key === key);
    if (!current) return;
    const updated = { ...current, ...patch };
    setLines((previous) => previous.map((line) => (line.key === key ? updated : line)));
    const problems = invalidLineFields(updated);
    setLineErrors((previous) => {
      const next: LineErrors = { ...(previous[key] ?? {}) };
      for (const field of Object.keys(patch)) {
        const lineField = field === "unitName" || field === "vatRate" ? null : (field as LineField);
        if (lineField && !problems[lineField]) delete next[lineField];
      }
      if (patch.quantity !== undefined && patch.quantity.trim() !== "" && problems.quantity) {
        next.quantity = true;
      }
      if (
        patch.unitPriceNet !== undefined &&
        /\d/.test(patch.unitPriceNet) &&
        problems.unitPriceNet
      ) {
        next.unitPriceNet = true;
      }
      return { ...previous, [key]: next };
    });
  }

  function addLine() {
    setLines((previous) => [
      ...previous,
      emptyLine(nextKey.current++, t("outgoingInvoices.newDraft.lines.unitDefault")),
    ]);
  }

  function removeLine(key: number) {
    setLines((previous) =>
      previous.length > 1 ? previous.filter((line) => line.key !== key) : previous,
    );
  }

  function submit() {
    if (submitting.current || createDraft.isPending) return;
    setShowTotalError(negativeTotal);
    const nextHeaderErrors = invalidHeaderFields(header);
    const nextLineErrors: Record<number, LineErrors> = {};
    for (const line of lines) {
      const problems = invalidLineFields(line);
      if (Object.keys(problems).length > 0) nextLineErrors[line.key] = problems;
    }
    setHeaderErrors(nextHeaderErrors);
    setLineErrors(nextLineErrors);
    if (
      Object.keys(nextHeaderErrors).length > 0 ||
      Object.keys(nextLineErrors).length > 0 ||
      negativeTotal
    ) {
      return;
    }
    submitting.current = true;
    createDraft.mutate(
      {
        companyId: header.companyId,
        customerId: header.customerId,
        voucherDate: header.voucherDate,
        paymentTermDays: paymentTermDaysFrom(header.paymentTermDays),
        lineItems: toLineItems(lines, t("outgoingInvoices.newDraft.lines.unitDefault")),
      },
      {
        onSuccess: () => {
          toast.success(t("outgoingInvoices.newDraft.toast.created"));
          void navigate({ to: "/outgoing-invoices" });
        },
        onError: (error) =>
          toast.error(t("outgoingInvoices.newDraft.toast.failed", { error: errorText(error) })),
        onSettled: () => {
          submitting.current = false;
        },
      },
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        to="/outgoing-invoices"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {t("outgoingInvoices.newDraft.back")}
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
        {t("outgoingInvoices.newDraft.title")}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {t("outgoingInvoices.newDraft.subtitle")}
      </p>

      {settingsQ.isError && (
        <div className="mt-4">
          <ErrorState error={settingsQ.error} onRetry={() => void settingsQ.refetch()} />
        </div>
      )}

      {settingsQ.isPending && (
        <p className="mt-4 text-sm text-muted-foreground">
          {t("outgoingInvoices.newDraft.loadingSettings")}
        </p>
      )}

      {noCompanyHasKey && (
        <p className="mt-4 rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
          {t("outgoingInvoices.newDraft.noKeyNotice")}
        </p>
      )}

      <div
        data-tour="outgoing-new-form"
        className="mt-6 space-y-6 rounded-xl border border-border bg-card p-5"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="min-w-0 space-y-1.5">
            <Label>
              {t("outgoingInvoices.newDraft.field.company")} <RequiredStern />
            </Label>
            <Combobox
              value={header.companyId}
              onValueChange={changeCompany}
              options={companyOptions}
              placeholder={t("outgoingInvoices.newDraft.field.companyPlaceholder")}
              invalid={!!headerErrors.companyId}
            />
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label>
              {t("outgoingInvoices.newDraft.field.date")} <RequiredStern />
            </Label>
            <DatePicker
              value={header.voucherDate}
              onChange={(value) => changeHeader({ voucherDate: value })}
              clearable={false}
              invalid={!!headerErrors.voucherDate}
            />
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label>{t("outgoingInvoices.newDraft.field.paymentTerm")}</Label>
            <Input
              inputMode="numeric"
              value={header.paymentTermDays}
              maxLength={3}
              placeholder={t("outgoingInvoices.newDraft.field.paymentTermPlaceholder")}
              aria-invalid={!!headerErrors.paymentTermDays}
              className={cn(headerErrors.paymentTermDays && INVALID_FIELD_CLASS)}
              onChange={(event) =>
                changeHeader({ paymentTermDays: event.target.value.replace(/[^0-9]/g, "") })
              }
            />
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label>
              {t("outgoingInvoices.newDraft.field.customer")} <RequiredStern />
            </Label>
            <Combobox
              value={header.customerId}
              onValueChange={(customerId) => changeHeader({ customerId })}
              disabled={!header.companyId}
              options={customers.map((customer) => {
                const hasContact = !!customer.accounting_external_id;
                return {
                  value: customer.id,
                  label: customer.name,
                  disabled: !hasContact,
                  hint: hasContact
                    ? undefined
                    : t("outgoingInvoices.newDraft.field.customerWithoutContact"),
                };
              })}
              placeholder={
                header.companyId
                  ? t("outgoingInvoices.newDraft.field.customerPlaceholder")
                  : t("outgoingInvoices.newDraft.field.customerFirstCompany")
              }
              emptyText={t("outgoingInvoices.newDraft.field.customerNone")}
              invalid={!!headerErrors.customerId}
            />
          </div>
        </div>

        <LineItems
          lines={lines}
          errors={lineErrors}
          onChange={changeLine}
          onAdd={addLine}
          onRemove={removeLine}
        />

        <div
          data-tour="outgoing-new-totals"
          className="flex items-center justify-end gap-6 border-t border-border pt-4 text-sm"
        >
          <div>
            <span className="text-muted-foreground">
              {t("outgoingInvoices.newDraft.totalNet")}:{" "}
            </span>
            <span className="font-medium tabular-nums text-foreground">
              {formatEUR(totals.net)}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">
              {t("outgoingInvoices.newDraft.totalGross")}:{" "}
            </span>
            <span className="font-semibold tabular-nums text-foreground">
              {formatEUR(totals.gross)}
            </span>
          </div>
        </div>

        <div data-tour="outgoing-new-submit" className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            {errorMessages.length > 0 && (
              <ul role="alert" className="list-disc space-y-0.5 pl-4 text-xs text-destructive">
                {errorMessages.map((message) => (
                  <li key={message.id}>{message.text}</li>
                ))}
              </ul>
            )}
          </div>
          <Button className="shrink-0" onClick={submit} disabled={createDraft.isPending}>
            {createDraft.isPending
              ? t("outgoingInvoices.newDraft.submitting")
              : t("outgoingInvoices.newDraft.submit")}
          </Button>
        </div>
      </div>
    </div>
  );
}
