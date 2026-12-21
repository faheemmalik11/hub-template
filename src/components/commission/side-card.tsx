import { Fragment, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ExternalLink, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Field } from "@/components/ui/feld";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { FeeKind } from "@/data";
import type { CommissionSide } from "@/kit/lib/commission";
import { useOnboardingPractice } from "@/kit/onboarding/practice-context";
import { errorText } from "@/lib/data/format";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { parseDecimal, type PartyForm, type SideForm } from "./deal-form";

const EMPTY_PARTY: PartyForm = { customerId: "", share: "", discount: "", discountReason: "" };

function sanitizeAmountInput(raw: string): string {
  const digitsAndSeparators = raw.replace(/[^0-9.,]/g, "");
  const separatorIndex = digitsAndSeparators.search(/[.,]/);
  if (separatorIndex === -1) return digitsAndSeparators;
  return (
    digitsAndSeparators.slice(0, separatorIndex + 1) +
    digitsAndSeparators.slice(separatorIndex + 1).replace(/[.,]/g, "")
  );
}

export function PayerToggleCard({
  side,
  enabled,
  onToggle,
  disabled,
}: {
  side: CommissionSide;
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={cn("rounded-lg border bg-card p-3", enabled ? "border-primary" : "border-border")}
    >
      <div className="flex items-center justify-between gap-2">
        <Users aria-hidden className="size-4 text-muted-foreground" />
        <Switch
          data-tour={side === "seller" ? "commission-seller-toggle" : undefined}
          checked={enabled}
          onCheckedChange={onToggle}
          disabled={disabled}
        />
      </div>
      <div className="mt-2 text-sm font-semibold text-foreground">
        {t(`commissionDeals.side.${side}`)}
      </div>
      <p className="text-xs text-muted-foreground">
        {t(`commissionDeals.side.${side}`)} {t("commissionDeals.side.pays")}
      </p>
    </div>
  );
}

export function SideCard({
  side,
  value,
  onChange,
  customerOptions,
  createCustomer,
  disabled,
  shareInvalid,
  errors = {},
  stepLabelSuffix,
}: {
  side: CommissionSide;
  value: SideForm;
  onChange: (next: SideForm) => void;
  customerOptions: ComboboxOption[];
  createCustomer: (name: string) => Promise<string>;
  disabled: boolean;
  /** Draws every payer's Share % input in the error colour, for a side whose shares don't sum to
   *  100 (or are still incomplete). Persistent, unlike the "Go to field" scroll-and-flash. */
  shareInvalid?: boolean;
  /** Field messages from `dealFormErrors`, keyed `rate`, `amount` and `parties.N.share|discount|discountReason`. */
  errors?: Record<string, string>;
  /** Appended to the step headings, only needed when buyer and seller are both shown at once. */
  stepLabelSuffix?: string;
}) {
  const { t } = useTranslation();
  const { expectedChoice } = useOnboardingPractice();
  const [creatingIndex, setCreatingIndex] = useState<number | null>(null);
  const partyMessages = [
    ...new Set(
      Object.entries(errors)
        .filter(([key]) => key.startsWith("parties."))
        .map(([, message]) => message),
    ),
  ];
  const set = (patch: Partial<SideForm>) => onChange({ ...value, ...patch });
  const setParty = (index: number, patch: Partial<SideForm["parties"][number]>) =>
    set({
      parties: value.parties.map((party, i) => (i === index ? { ...party, ...patch } : party)),
    });
  const availableCustomerOptions = (index: number) => {
    const chosenByOthers = new Set(
      value.parties.flatMap((party, i) =>
        i === index ? [] : party.customerId ? [party.customerId] : [],
      ),
    );
    const options = customerOptions.filter((option) => !chosenByOthers.has(option.value));
    const partyTarget =
      index === 0
        ? `commission-${side}-payer-customer`
        : `commission-${side}-payer-customer-${index + 1}`;
    const expectedLabel =
      expectedChoice && expectedChoice.target.split("|").includes(partyTarget)
        ? expectedChoice.label
        : null;
    if (!expectedLabel) return options;
    return options.map((option) =>
      option.label === expectedLabel
        ? option
        : {
            ...option,
            disabled: true,
            hint: t("commissionDeals.side.practiceExpectedChoiceHint", { name: expectedLabel }),
          },
    );
  };
  const lastPartyHasNoCustomer =
    value.parties.length > 0 && !value.parties[value.parties.length - 1].customerId;
  const addParty = () => {
    const added = [...value.parties, EMPTY_PARTY];
    const parties =
      added.length === 1
        ? added.map((party) => ({ ...party, share: "100" }))
        : added.length === 2
          ? added.map((party) => ({ ...party, share: "" }))
          : added;
    set({ parties });
  };
  const removeParty = (index: number) => {
    const remaining = value.parties.filter((_, i) => i !== index);
    const parties =
      remaining.length === 1 ? remaining.map((party) => ({ ...party, share: "100" })) : remaining;
    set({ parties });
  };

  const createPayerCustomer = async (index: number, name: string) => {
    setCreatingIndex(index);
    try {
      const customerId = await createCustomer(name);
      setParty(index, { customerId });
    } catch (error) {
      toast.error(t("commissionDeals.side.customerFailed"), { description: errorText(error) });
    } finally {
      setCreatingIndex(null);
    }
  };

  const heading = (key: string) => (stepLabelSuffix ? `${t(key)} (${stepLabelSuffix})` : t(key));
  const totalSharePercent =
    value.parties.length <= 1
      ? 100
      : value.parties.reduce((sum, party) => sum + (parseDecimal(party.share) ?? 0), 0);
  const anyShareFilled = value.parties.some((party) => party.share.trim() !== "");
  const showAllocationSummary = value.parties.length > 1 && anyShareFilled;
  const allocationOk = !shareInvalid;

  const reasonRow = (party: PartyForm, index: number, colSpan: number) =>
    party.discount.trim() !== "" && (
      <TableRow key={`${index}-reason`} className="border-none">
        <TableCell
          colSpan={colSpan}
          className="pt-0"
          data-tour={
            side === "buyer" && index === 0 ? "commission-buyer-discount-reason" : undefined
          }
        >
          <Label className="text-xs text-muted-foreground">
            {t("commissionDeals.side.discountReasonOptional")}
          </Label>
          <Input
            value={party.discountReason}
            onChange={(event) => setParty(index, { discountReason: event.target.value })}
            placeholder={t("commissionDeals.side.discountReasonEmpty")}
            aria-label={t("commissionDeals.side.discountReason")}
            disabled={disabled}
            className="mt-1"
          />
        </TableCell>
      </TableRow>
    );

  return (
    <div className="space-y-4">
      <div
        id={`side-${side}-fee`}
        data-tour={side === "buyer" ? "commission-buyer-rate" : "commission-seller-rate"}
      >
        <Label className="text-xs font-semibold text-foreground">
          {heading("commissionDeals.side.step2")}
        </Label>
        <div className="mt-2 grid gap-3 @sm:grid-cols-2">
          <Field className="space-y-1.5">
            <Label>{t("commissionDeals.side.feeKind")}</Label>
            <Select
              value={value.feeKind}
              onValueChange={(feeKind) => set({ feeKind: feeKind as FeeKind })}
              disabled={disabled}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="percent">{t("commissionDeals.side.percent")}</SelectItem>
                <SelectItem value="fixed">{t("commissionDeals.side.fixed")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {value.feeKind === "percent" ? (
            <Field className="space-y-1.5">
              <Label>{t("commissionDeals.side.rate")}</Label>
              <div className="relative">
                <Input
                  inputMode="decimal"
                  value={value.rate}
                  onChange={(event) => set({ rate: sanitizeAmountInput(event.target.value) })}
                  placeholder={t("commissionDeals.side.ratePlaceholder")}
                  disabled={disabled}
                  aria-invalid={Boolean(errors.rate)}
                  className="pr-24"
                />
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
                  {t("commissionDeals.side.beforeVat")}
                </span>
              </div>
              {errors.rate && (
                <p role="alert" className="text-xs text-destructive">
                  {errors.rate}
                </p>
              )}
            </Field>
          ) : (
            <Field className="space-y-1.5">
              <Label>{t("commissionDeals.side.amount")}</Label>
              <Input
                inputMode="decimal"
                value={value.amount}
                onChange={(event) => set({ amount: sanitizeAmountInput(event.target.value) })}
                disabled={disabled}
                aria-invalid={Boolean(errors.amount)}
              />
              {errors.amount && (
                <p role="alert" className="text-xs text-destructive">
                  {errors.amount}
                </p>
              )}
            </Field>
          )}
        </div>
      </div>

      <div
        id={`side-${side}-payers`}
        data-tour={side === "buyer" ? "commission-buyer-payer" : "commission-seller-payer"}
        className="@container"
      >
        <Label className="text-xs font-semibold text-foreground">
          {heading("commissionDeals.side.step3")}
        </Label>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {t("commissionDeals.side.shareHint")}
        </p>

        <div className="mt-2 hidden @lg:block">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead className="w-48 whitespace-nowrap">
                  {t("commissionDeals.side.customer")}
                </TableHead>
                <TableHead className="w-24 whitespace-nowrap">
                  {t("commissionDeals.side.share")}
                </TableHead>
                <TableHead className="w-28 whitespace-nowrap">
                  {t("commissionDeals.side.discount")}
                </TableHead>
                <TableHead className="w-9 whitespace-nowrap" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {value.parties.map((party, index) => (
                <Fragment key={index}>
                  <TableRow>
                    <TableCell
                      className="align-top pl-0"
                      data-tour={
                        index === 0
                          ? `commission-${side}-payer-customer`
                          : `commission-${side}-payer-customer-${index + 1}`
                      }
                    >
                      <Combobox
                        value={party.customerId || null}
                        onValueChange={(customerId) =>
                          setParty(index, { customerId: customerId ?? "" })
                        }
                        options={availableCustomerOptions(index)}
                        placeholder={t("commissionDeals.side.payerPlaceholder")}
                        searchPlaceholder={t("commissionDeals.side.payerSearch")}
                        emptyText={t("commissionDeals.side.noCustomers")}
                        onCreateNew={(name) => createPayerCustomer(index, name)}
                        disabled={disabled || creatingIndex === index}
                        clearable
                        className="pl-2"
                      />
                    </TableCell>
                    <TableCell
                      className="align-top pl-0"
                      data-tour={
                        side === "buyer" && index <= 1 ? "commission-buyer-shares" : undefined
                      }
                    >
                      <Input
                        inputMode="decimal"
                        value={party.share}
                        onChange={(event) =>
                          setParty(index, { share: sanitizeAmountInput(event.target.value) })
                        }
                        placeholder={t("commissionDeals.side.sharePlaceholder")}
                        aria-label={t("commissionDeals.side.share")}
                        aria-invalid={shareInvalid || Boolean(errors[`parties.${index}.share`])}
                        title={
                          value.parties.length <= 1
                            ? t("commissionDeals.side.shareLockedTooltip")
                            : undefined
                        }
                        className={cn(
                          "pl-2",
                          shareInvalid && "border-destructive focus-visible:ring-destructive/30",
                        )}
                        disabled={disabled || value.parties.length <= 1}
                      />
                    </TableCell>
                    <TableCell
                      className="align-top pl-0"
                      data-tour={
                        side === "buyer" && index === 0 ? "commission-buyer-discount" : undefined
                      }
                    >
                      <Input
                        inputMode="decimal"
                        value={party.discount}
                        onChange={(event) =>
                          setParty(index, { discount: sanitizeAmountInput(event.target.value) })
                        }
                        placeholder={t("commissionDeals.side.discountPlaceholder")}
                        aria-label={t("commissionDeals.side.discount")}
                        aria-invalid={Boolean(errors[`parties.${index}.discount`])}
                        title={t("commissionDeals.side.discountTooltip")}
                        className="pl-2"
                        disabled={disabled}
                      />
                    </TableCell>
                    <TableCell className="align-top">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => removeParty(index)}
                        aria-label={t("commissionDeals.side.remove")}
                        disabled={disabled}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                  {reasonRow(party, index, 4)}
                </Fragment>
              ))}
              {partyMessages.length > 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="space-y-0.5 text-xs text-destructive">
                    {partyMessages.map((message) => (
                      <p key={message} role="alert">
                        {message}
                      </p>
                    ))}
                  </TableCell>
                </TableRow>
              )}
              {shareInvalid && (
                <TableRow>
                  <TableCell colSpan={4} className="text-xs text-destructive">
                    {t("commissionDeals.side.shareInvalidMultiple")}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <div className="mt-2 space-y-2 @lg:hidden">
          {value.parties.map((party, index) => (
            <div key={index} className="space-y-2 rounded-lg border border-border/60 p-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs text-muted-foreground">
                  {t("commissionDeals.side.customer")}
                </Label>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => removeParty(index)}
                  aria-label={t("commissionDeals.side.remove")}
                  disabled={disabled}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
              <div
                data-tour={
                  index === 0
                    ? `commission-${side}-payer-customer`
                    : `commission-${side}-payer-customer-${index + 1}`
                }
              >
                <Combobox
                  value={party.customerId || null}
                  onValueChange={(customerId) => setParty(index, { customerId: customerId ?? "" })}
                  options={availableCustomerOptions(index)}
                  placeholder={t("commissionDeals.side.payerPlaceholder")}
                  searchPlaceholder={t("commissionDeals.side.payerSearch")}
                  emptyText={t("commissionDeals.side.noCustomers")}
                  onCreateNew={(name) => createPayerCustomer(index, name)}
                  disabled={disabled || creatingIndex === index}
                  clearable
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div
                  className="space-y-1"
                  data-tour={side === "buyer" && index <= 1 ? "commission-buyer-shares" : undefined}
                >
                  <Label className="text-xs text-muted-foreground">
                    {t("commissionDeals.side.share")}
                  </Label>
                  <Input
                    inputMode="decimal"
                    value={party.share}
                    onChange={(event) =>
                      setParty(index, { share: sanitizeAmountInput(event.target.value) })
                    }
                    placeholder={t("commissionDeals.side.sharePlaceholder")}
                    aria-label={t("commissionDeals.side.share")}
                    aria-invalid={shareInvalid || Boolean(errors[`parties.${index}.share`])}
                    className={cn(
                      shareInvalid && "border-destructive focus-visible:ring-destructive/30",
                    )}
                    disabled={disabled || value.parties.length <= 1}
                  />
                </div>
                <div
                  className="space-y-1"
                  data-tour={
                    side === "buyer" && index === 0 ? "commission-buyer-discount" : undefined
                  }
                >
                  <Label className="text-xs text-muted-foreground">
                    {t("commissionDeals.side.discount")}
                  </Label>
                  <Input
                    inputMode="decimal"
                    value={party.discount}
                    onChange={(event) =>
                      setParty(index, { discount: sanitizeAmountInput(event.target.value) })
                    }
                    placeholder={t("commissionDeals.side.discountPlaceholder")}
                    aria-label={t("commissionDeals.side.discount")}
                    aria-invalid={Boolean(errors[`parties.${index}.discount`])}
                    disabled={disabled}
                  />
                </div>
              </div>
              {party.discount.trim() !== "" && (
                <div
                  className="space-y-1"
                  data-tour={
                    side === "buyer" && index === 0 ? "commission-buyer-discount-reason" : undefined
                  }
                >
                  <Label className="text-xs text-muted-foreground">
                    {t("commissionDeals.side.discountReasonOptional")}
                  </Label>
                  <Input
                    value={party.discountReason}
                    onChange={(event) => setParty(index, { discountReason: event.target.value })}
                    placeholder={t("commissionDeals.side.discountReasonEmpty")}
                    aria-label={t("commissionDeals.side.discountReason")}
                    aria-invalid={Boolean(errors[`parties.${index}.discountReason`])}
                    disabled={disabled}
                  />
                </div>
              )}
            </div>
          ))}
          {partyMessages.map((message) => (
            <p key={message} role="alert" className="text-xs text-destructive">
              {message}
            </p>
          ))}
          {shareInvalid && (
            <p className="text-xs text-destructive">
              {t("commissionDeals.side.shareInvalidMultiple")}
            </p>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              className="shadow-none"
              variant="outline"
              size="sm"
              onClick={addParty}
              disabled={disabled || lastPartyHasNoCustomer}
            >
              <Plus className="size-4" /> {t("commissionDeals.side.addPayer")}
            </Button>
            <Button variant="link" size="sm" className="h-auto p-0" asChild>
              <Link to="/customers" target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" /> {t("commissionDeals.side.fullCustomerLink")}
              </Link>
            </Button>
          </div>
          {showAllocationSummary && (
            <span
              className={cn("text-xs font-medium", allocationOk ? "text-success" : "text-warning")}
            >
              {allocationOk
                ? t("commissionDeals.side.allocatedOk")
                : t("commissionDeals.side.allocatedRemaining", {
                    percent: Math.round((100 - totalSharePercent) * 10) / 10,
                  })}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
