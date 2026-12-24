import { Check, Minus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { readableErrorMessage } from "../feedback/query-states";
import { VALIDATION_GATES, type ValidationGateKey } from "../invoice-review/review";
import {
  allChecked,
  allCheckedEntry,
  tickedKeys,
  tickEntry,
  type TickHistoryRow,
  type TickItem,
} from "../../lib/check-ticks";
import {
  allReceiptChecks,
  type CheckStatus,
  type CheckSureness,
  type CompanyForReceiptChecks,
  type ReceiptAccountForChecks,
  type ReceiptCheckKey,
} from "../../lib/receipt-checks";
import { Button, Checkbox, Tooltip, TooltipContent, TooltipTrigger } from "../../ui";
import { cn } from "../../lib/class-names";

const GATE_BADGE: Record<CheckStatus, string> = {
  ok: "text-success",
  warn: "text-warning",
  fail: "text-danger",
  unknown: "text-muted-foreground",
};

function gateStatus(value: boolean | null | undefined): CheckStatus {
  if (value === true) return "ok";
  if (value === false) return "fail";
  return "unknown";
}

function StatusBadge({ status }: { status: CheckStatus }) {
  const Icon = status === "ok" ? Check : status === "fail" ? X : Minus;
  return (
    <span className={cn("flex size-4 shrink-0 items-center justify-center", GATE_BADGE[status])}>
      <Icon aria-hidden className="size-4" />
    </span>
  );
}

export interface FrontChecklistGate {
  key: ValidationGateKey;
  label: string;
  hint: string;
  value: boolean | null | undefined;
}

export interface FrontChecklistDocument {
  recipientName: string | null;
  recipientAddress: string | null;
  company: CompanyForReceiptChecks | null;
  propertyCode: string | null;
  companyCodesOfProperty: string[];
  accounts: ReceiptAccountForChecks[];
  supplierKnownFlag: boolean | null | undefined;
  hasSupplier: boolean;
}

export interface FrontChecklistHistoryEntry {
  type: string;
  text: string;
  data: Record<string, unknown>;
}

export interface FrontChecklistLabels {
  title: string;
  smallAmountBadge: string;
  smallAmountHint: string;
  automaticSectionTitle: string;
  automaticSummary: (passed: number, total: number) => string;
  manualSectionTitle: string;
  progress: (done: number, total: number) => string;
  allCheckedBy: (actor: string, occurredAtFormatted: string) => string;
  markAllChecked: string;
  gateStatusText: (status: CheckStatus) => string;
  checkLabel: (key: ReceiptCheckKey) => string;
  checkReasonText: (key: ReceiptCheckKey, reason: string, params: Record<string, string>) => string;
  suretyText: (sureness: CheckSureness) => string;
  tickFailed: (reason: string) => string;
}

export function FrontChecklist({
  gates,
  document,
  history,
  lastAllChecked,
  smallAmount,
  onTick,
  onAllChecked,
  labels,
  readOnly = false,
}: {
  gates: FrontChecklistGate[];
  document: FrontChecklistDocument;
  history: TickHistoryRow[];
  lastAllChecked?: { actor: string | null; occurredAtFormatted: string } | null;
  smallAmount?: boolean;
  onTick: (entry: FrontChecklistHistoryEntry) => Promise<void>;
  onAllChecked: (entry: FrontChecklistHistoryEntry) => Promise<void>;
  labels: FrontChecklistLabels;
  readOnly?: boolean;
}) {
  const [saving, setSaving] = useState(false);

  const checks = useMemo(
    () =>
      allReceiptChecks({
        recipientName: document.recipientName,
        recipientAddress: document.recipientAddress,
        company: document.company,
        propertyCode: document.propertyCode,
        companyCodesOfProperty: document.companyCodesOfProperty,
        accounts: document.accounts,
        supplierKnownFlag: document.supplierKnownFlag,
        hasSupplier: document.hasSupplier,
      }),
    [document],
  );

  const automaticChecks = VALIDATION_GATES.flatMap((key) => {
    const gate = gates.find((candidate) => candidate.key === key);
    return gate ? [{ key, gate, status: gateStatus(gate.value) }] : [];
  });
  const automaticPassed = automaticChecks.filter((check) => check.status === "ok").length;
  const automaticApplicable = automaticChecks.filter((check) => check.status !== "unknown").length;
  const automaticFailed = automaticChecks.filter((check) => check.status === "fail").length;

  const items: TickItem[] = checks.map((check) => ({
    key: `check:${check.key}`,
    status: check.status,
  }));
  const ticked = tickedKeys(items, history);
  const everythingChecked = allChecked(items, ticked);

  async function writeTick(item: TickItem, isTicked: boolean) {
    setSaving(true);
    try {
      const entry = tickEntry(item, isTicked);
      await onTick({ ...entry, text: `${isTicked ? "Checked" : "Unchecked"}: ${item.key}` });
    } catch (error) {
      toast.error(labels.tickFailed(readableErrorMessage(error, "")));
    } finally {
      setSaving(false);
    }
  }

  async function writeAllChecked() {
    setSaving(true);
    try {
      const entry = allCheckedEntry(items);
      await onAllChecked({ ...entry, text: `All checks confirmed (${items.length})` });
    } catch (error) {
      toast.error(labels.tickFailed(readableErrorMessage(error, "")));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-brand-soft/35">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-soft/25 bg-brand-wash/40 px-5 py-3">
        <h2 className="text-base font-semibold uppercase tracking-wide text-brand-dark">
          {labels.title}
        </h2>
        {smallAmount && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                {labels.smallAmountBadge}
              </span>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">{labels.smallAmountHint}</TooltipContent>
          </Tooltip>
        )}
      </div>
      <div className="space-y-5 bg-card p-5">
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              {labels.automaticSectionTitle}
            </h3>
            <span
              className={cn(
                "rounded-md px-2 py-0.5 text-xs",
                automaticFailed > 0
                  ? "bg-danger-soft text-danger"
                  : "bg-muted text-muted-foreground",
              )}
            >
              {labels.automaticSummary(automaticPassed, automaticApplicable)}
            </span>
          </div>
          <ul className="grid grid-cols-1 gap-2 text-sm text-foreground sm:grid-cols-2 xl:grid-cols-4">
            {automaticChecks.map(({ key, gate, status }) => {
              return (
                <Tooltip key={key}>
                  <TooltipTrigger asChild>
                    <li
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg border px-3 py-2",
                        status === "fail"
                          ? "border-danger/30 bg-danger-soft/60"
                          : "border-border bg-background",
                      )}
                    >
                      <StatusBadge status={status} />
                      <span className={cn(status === "fail" && "text-danger")}>{gate.label}</span>
                    </li>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    {`${gate.hint}: ${labels.gateStatusText(status)}`}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </ul>
        </div>
        <div className="border-t border-border pt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">{labels.manualSectionTitle}</h3>
            <div className="flex flex-wrap items-center gap-3">
              <span aria-hidden className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                <span
                  className="block h-full rounded-full bg-primary transition-all"
                  style={{ width: `${items.length ? (ticked.size / items.length) * 100 : 0}%` }}
                />
              </span>
              <span className="text-xs text-muted-foreground">
                {labels.progress(ticked.size, items.length)}
              </span>
              {everythingChecked && lastAllChecked && (
                <span className="text-xs text-muted-foreground">
                  {labels.allCheckedBy(
                    lastAllChecked.actor ?? "?",
                    lastAllChecked.occurredAtFormatted,
                  )}
                </span>
              )}
              <Button
                size="sm"
                onClick={writeAllChecked}
                disabled={saving || readOnly || everythingChecked}
              >
                {labels.markAllChecked}
              </Button>
            </div>
          </div>
          <ul className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            {checks.map((check) => {
              const item = { key: `check:${check.key}`, status: check.status };
              const label = labels.checkLabel(check.key);
              const checkboxId = `front-check-${check.key}`;
              return (
                <Tooltip key={check.key}>
                  <TooltipTrigger asChild>
                    <li>
                      <label
                        htmlFor={checkboxId}
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-foreground transition-colors",
                          ticked.has(item.key)
                            ? "border-border bg-muted/50"
                            : "border-border bg-background hover:bg-muted/50",
                          (saving || readOnly) && "cursor-default",
                        )}
                      >
                        <Checkbox
                          id={checkboxId}
                          checked={ticked.has(item.key)}
                          disabled={saving || readOnly}
                          onCheckedChange={(value) => writeTick(item, value === true)}
                        />
                        <span>{label}</span>
                      </label>
                    </li>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    {`${labels.checkReasonText(check.key, check.reason, check.params)} ${labels.suretyText(check.sureness)}`}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}

export const englishFrontChecklistLabels: FrontChecklistLabels = {
  title: "Validation result",
  smallAmountBadge: "Small amount, 250 euros or less",
  smallAmountHint: "A gross amount of 250 euros or less does not need an invoice number or date.",
  automaticSectionTitle: "Automatic checks",
  automaticSummary: (passed, total) => `${passed} of ${total} passed`,
  manualSectionTitle: "Manual checks",
  progress: (done, total) => `${done} of ${total} done`,
  allCheckedBy: (actor, occurredAtFormatted) => `Checked by ${actor} on ${occurredAtFormatted}`,
  markAllChecked: "Mark everything as checked",
  gateStatusText: (status) =>
    status === "ok" ? "Passed" : status === "fail" ? "Failed" : "Not checked yet",
  checkLabel: (key) =>
    ({
      recipientAddress: "Recipient address matches the company",
      companySpelling: "Company name is spelled correctly",
      serviceFitsCompany: "The service fits the company",
      iban: "IBAN is known for this supplier",
    })[key],
  checkReasonText: (_key, reason) => reason,
  suretyText: (sureness) =>
    sureness === "high" ? "Sure." : sureness === "medium" ? "Fairly sure." : "Not sure.",
  tickFailed: (reason) => `Could not save. ${reason}`,
};
