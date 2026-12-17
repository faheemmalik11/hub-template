import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/feld";
import { Label } from "@/components/ui/label";
import { useEmployees } from "@/data";
import { COMMISSION_DEAL_PRACTICE_TASK_ID } from "@/features/onboarding-practice/commission-deal-practice-task";
import { useOnboardingPractice } from "@/kit/onboarding/practice-context";
import { Trans, useTranslation } from "@/lib/i18n";
import type { Customer } from "@/lib/data/types";
import type { PropstackContactDetails } from "@/data/properties/listings";
import type { Deal } from "@/data/deals/deals";
import type { DealForm } from "./deal-form";
import { ReferrerContactSuggestion } from "./referrer-contact-suggestion";

type FlagKey = "ownLead" | "fromViewing" | "costsClosed" | "readyForBookkeeping";

const BONUS_FLAGS: FlagKey[] = ["ownLead", "fromViewing", "costsClosed"];

export function DealFactsCard({
  form,
  onChange,
  customerOptions,
  disabled,
  assignsBrokers,
  onJumpToField,
  property,
  customers,
  onLinkReferrerFromCrm,
  onCreateReferrerFromCrm,
}: {
  form: DealForm;
  onChange: (patch: Partial<DealForm>) => void;
  customerOptions: ComboboxOption[];
  disabled: boolean;
  assignsBrokers: boolean;
  onJumpToField?: (tab: string, id: string) => void;
  property: Deal["property"];
  customers: Customer[];
  onLinkReferrerFromCrm: (customerId: string) => void;
  onCreateReferrerFromCrm: (contact: PropstackContactDetails) => void;
}) {
  const { t } = useTranslation();
  const handler = form.handledBy ?? form.acquiredBy;
  const leadOwnerIsAnotherBroker =
    !form.ownLead && form.acquiredBy !== null && form.acquiredBy !== handler;
  const costsClosedHasNoEffect = !form.ownLead && !leadOwnerIsAnotherBroker;

  const renderFlag = (flag: FlagKey) => (
    <label
      key={flag}
      id={`field-${flag === "costsClosed" ? "costs-closed" : flag}`}
      className="flex items-start gap-2 text-sm text-foreground"
    >
      <Checkbox
        className="mt-0.5"
        checked={form[flag]}
        onCheckedChange={(checked) => onChange({ [flag]: checked === true })}
        disabled={disabled}
      />
      <span className="block space-y-0.5">
        <span className="block font-medium">{t(`commissionDeals.facts.${flag}`)}</span>
        <span className="block text-xs text-muted-foreground">
          {flag === "readyForBookkeeping" ? (
            <Trans
              i18nKey="commissionDeals.facts.readyForBookkeepingHint"
              components={{ strong: <strong className="font-semibold text-foreground" /> }}
            />
          ) : (
            t(`commissionDeals.facts.${flag}Hint`)
          )}
        </span>
        {flag === "costsClosed" && onJumpToField && (
          <button
            type="button"
            onClick={() => onJumpToField("calculation", "deal-costs-section")}
            className="block text-xs font-medium text-brand-dark underline-offset-4 hover:underline"
          >
            {t("commissionDeals.facts.viewCostList")}
          </button>
        )}
        {flag === "costsClosed" && costsClosedHasNoEffect && (
          <span className="block text-xs text-muted-foreground">
            {t("commissionDeals.facts.costsClosedNoEffectHint")}
          </span>
        )}
      </span>
    </label>
  );

  return (
    <div>
      {assignsBrokers && <BrokerFields form={form} onChange={onChange} disabled={disabled} />}
      <div className="@container mt-4">
        <div className="grid gap-3 @md:grid-cols-2">{BONUS_FLAGS.map(renderFlag)}</div>
        <div className="mt-3 border-t border-border/60 pt-3">
          {renderFlag("readyForBookkeeping")}
        </div>
      </div>
      <Field className="mt-4 space-y-1.5">
        <Label>{t("commissionDeals.facts.referrer")}</Label>
        <Combobox
          value={form.referrerCustomerId}
          onValueChange={(referrerCustomerId) => onChange({ referrerCustomerId })}
          options={customerOptions}
          placeholder={t("commissionDeals.facts.referrerPlaceholder")}
          searchPlaceholder={t("commissionDeals.side.payerSearch")}
          emptyText={t("commissionDeals.side.noCustomers")}
          disabled={disabled}
          clearable
        />
        <ReferrerContactSuggestion
          property={property}
          customers={customers}
          value={form.referrerCustomerId}
          onLinkExisting={onLinkReferrerFromCrm}
          onCreateFromContact={onCreateReferrerFromCrm}
          disabled={disabled}
        />
      </Field>
    </div>
  );
}

function BrokerFields({
  form,
  onChange,
  disabled,
}: {
  form: DealForm;
  onChange: (patch: Partial<DealForm>) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const { activeTaskId } = useOnboardingPractice();
  const isPracticeDeal = activeTaskId === COMMISSION_DEAL_PRACTICE_TASK_ID;
  const employeesQ = useEmployees({ includeDemo: isPracticeDeal });
  const options: ComboboxOption[] = (employeesQ.data ?? [])
    .filter((employee) => employee.is_active)
    .filter((employee) => employee.is_demo === isPracticeDeal)
    .map((employee) => ({ value: employee.id, label: employee.name ?? employee.email }));
  // Practice only, with just two stand-in identities to choose from: without this, a learner
  // could pick the same one in both fields and commission_deal_ownership_split would never fire,
  // with nothing in the UI explaining why. Real deals keep picking the same person for both valid
  // (acquiredByNeedsHandlerHint below already covers that case), so this never touches them.
  const excludeFromOptions = (list: ComboboxOption[], excludedId: string | null) =>
    !isPracticeDeal || !excludedId
      ? list
      : list.map((option) =>
          option.value === excludedId
            ? {
                ...option,
                disabled: true,
                hint: t("commissionDeals.facts.practiceDistinctFromOtherHint"),
              }
            : option,
        );
  const handledByOptions = excludeFromOptions(options, form.acquiredBy);
  const acquiredByOptions = excludeFromOptions(options, form.handledBy);
  const acquiredByHint = form.ownLead
    ? t("commissionDeals.facts.acquiredByDisabledHint")
    : !form.handledBy
      ? t("commissionDeals.facts.acquiredByNeedsHandlerHint")
      : null;
  return (
    <div className="@container mt-4 grid gap-3 @md:grid-cols-2">
      <Field id="field-handled-by" data-tour="commission-handled-by" className="space-y-1.5">
        <Label>{t("commissionDeals.facts.handledBy")}</Label>
        <Combobox
          value={form.handledBy}
          onValueChange={(handledBy) => onChange({ handledBy })}
          options={handledByOptions}
          disabled={disabled}
          clearable
        />
      </Field>
      <Field data-tour="commission-acquired-by" className="space-y-1.5">
        <Label>{t("commissionDeals.facts.acquiredBy")}</Label>
        <Combobox
          value={form.acquiredBy}
          onValueChange={(acquiredBy) => onChange({ acquiredBy })}
          options={acquiredByOptions}
          disabled={disabled || form.ownLead}
          clearable
        />
        {acquiredByHint && <p className="text-xs text-muted-foreground">{acquiredByHint}</p>}
      </Field>
    </div>
  );
}
