import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ExternalLink,
  ImageOff,
  Info,
  MoreHorizontal,
} from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/feld";
import { AmountInput } from "@/components/ui/amount-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ReviewLine } from "@/kit/ui";
import { useEmitOnboardingEvent } from "@/kit/components/onboarding";
import { useOnboardingPractice } from "@/kit/onboarding/practice-context";
import { ErrorState, TableSkeleton } from "@/components/documents/query-states";
import { UnsavedChangesGuard } from "@/components/records/unsaved-changes-guard";
import { DealStatusStepper } from "@/components/commission/deal-status-stepper";
import { BonusSuggestionsCard } from "@/components/commission/bonus-suggestions-card";
import { DealCommissionOverviewCard } from "@/components/commission/deal-commission-overview-card";
import { DealDonationCard } from "@/components/commission/deal-donation-card";
import { DealReferrerBonusCard } from "@/components/commission/deal-referrer-bonus-card";
import { DealCostsCard } from "@/components/commission/deal-costs-card";
import { DealFactsCard } from "@/components/commission/deal-facts-card";
import { CrmChangesCard } from "@/components/commission/crm-changes-card";
import { UnmaintainedCrmFieldsCard } from "@/components/commission/unmaintained-crm-fields-card";
import { DEAL_TABS, type DealTab } from "@/components/commission/deal-tabs";
import { DealInvoicesCard } from "@/components/commission/deal-invoices-card";
import { DraftInvoices } from "@/components/commission/draft-invoices";
import { DraftInvoicePreviewTeaser } from "@/components/commission/draft-invoice-preview-teaser";
import { PayerToggleCard, SideCard } from "@/components/commission/side-card";
import { dealFormErrors, sideErrorsOf } from "@/lib/forms/commission-deal-schema";
import { useShellLeafLabel } from "@/kit/components/shell";
import {
  SIDES,
  calculateDealForm,
  dealFormOf,
  invoiceInputsOf,
  parseDecimal,
  readDealNote,
  saveInputOf,
  type DealForm,
  parsePercent,
} from "@/components/commission/deal-form";
import type { CommissionSide } from "@/kit/lib/commission";
import {
  useApproveDeal,
  useCompanies,
  useCreateCustomer,
  useCreateDealInvoices,
  useCustomers,
  useInvoiceSettings,
  useDeal,
  useEmployees,
  useSaveDeal,
  useUpdateProperty,
} from "@/data";
import type { Deal } from "@/data";
import type { PropstackContactDetails } from "@/data/properties/listings";
import { useFeature } from "@/data/use-feature";
import { PERMISSIONS } from "@/config/permissions";
import { EDGE_FUNCTION } from "@/config/edge-functions";
import { pageTitle } from "@/config/brand";
import { useAuth } from "@/lib/auth";
import { sb } from "@/data/client";
import { propstackUnitUrl } from "@/lib/crm/propstack";
import { edgeFunctionErrorText, errorText, formatDateTime } from "@/lib/data/format";
import { useTranslation } from "@/lib/i18n";
import { tabSearch, useTabParam } from "@/lib/use-tab-param";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-changes-guard";
import { cn } from "@/lib/utils";

const DEAL_TAB_LABEL_KEY: Record<DealTab, string> = {
  dealDetails: "commissionDeals.tabs.dealDetails",
  ownership: "commissionDeals.tabs.ownership",
  calculation: "commissionDeals.tabs.calculation",
  invoices: "commissionDeals.tabs.invoices",
};

const EMPTY_REVIEW_LINES: readonly ReviewLine[] = [];

export const Route = createFileRoute("/commission-deals/$id")({
  head: () => ({ meta: [{ title: pageTitle("Provision") }] }),
  staticData: { titleKey: "commission" },
  validateSearch: (input: Record<string, unknown>) => tabSearch(input),
  component: CommissionDealPage,
});

function CommissionDealPage() {
  const { id } = Route.useParams();
  const { t } = useTranslation();
  const dealQ = useDeal(id);
  useShellLeafLabel(dealQ.data ? (dealQ.data.property?.name ?? dealQ.data.property_label) : null);
  const notFound = !dealQ.isLoading && !dealQ.error && !dealQ.data;

  return (
    <div>
      {!notFound && (
        <Link
          to="/commission-deals"
          className="mt-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> {t("commissionDeals.back")}
        </Link>
      )}
      {dealQ.isLoading ? (
        <div className="mt-4">
          <TableSkeleton rows={6} cols={2} />
        </div>
      ) : dealQ.error ? (
        <div className="mt-4">
          <ErrorState error={dealQ.error} onRetry={() => dealQ.refetch()} />
        </div>
      ) : !dealQ.data ? (
        <div className="mx-auto max-w-md py-20 text-center">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {t("commissionDeals.notFoundTitle")}
          </h1>
          <p className="mt-2 text-base text-muted-foreground">{t("commissionDeals.notFound")}</p>
          <Button asChild className="mt-6">
            <Link to="/commission-deals">{t("commissionDeals.toOverview")}</Link>
          </Button>
        </div>
      ) : (
        <DealEditor deal={dealQ.data} />
      )}
    </div>
  );
}

function DealPropertyThumbnail({ url }: { url: string | null }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <ImageOff className="size-4" />
      </div>
    );
  }
  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="size-10 shrink-0 rounded-md object-cover"
    />
  );
}

async function pushDueDateToCrm(propertyId: string): Promise<void> {
  const { error } = await sb.functions.invoke(EDGE_FUNCTION.propstackPaymentDueDatePush, {
    body: { property_id: propertyId },
  });
  if (error) throw new Error(await edgeFunctionErrorText(error));
}

async function pushDealValuesToCrm(dealId: string): Promise<void> {
  const { error } = await sb.functions.invoke(EDGE_FUNCTION.propstackDealValuesPush, {
    body: { deal_id: dealId },
  });
  if (error) throw new Error(await edgeFunctionErrorText(error));
}

function DealEditor({ deal }: { deal: Deal }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const emitOnboardingEvent = useEmitOnboardingEvent();
  const mayEditAny = can(PERMISSIONS.documentsWrite);
  const mayEdit =
    deal.status !== "settled" &&
    deal.status !== "cancelled" &&
    (mayEditAny ||
      (can(PERMISSIONS.dealsSubmit) && (deal.status === "incomplete" || deal.status === "ready")));
  // The money side of the deal (price, VAT, fee rates, payers, shares, discounts) is locked once
  // invoiced, because real invoices already reference that exact data. Ownership facts and the
  // cost list stay editable after invoicing — costs_closed in particular is meant to be ticked
  // once invoicing is already done, as part of the bonus payout workflow.
  const mayEditFinancials = mayEdit && deal.status !== "invoiced";
  const mayApprove = can(PERMISSIONS.invoicesApprove);
  const suggestsBonuses = useFeature(PERMISSIONS.bonusesSuggest) && can(PERMISSIONS.bonusesReview);
  const suggestsReferrerBonuses =
    useFeature(PERMISSIONS.bonusesSuggestReferrer) && can(PERMISSIONS.bonusesReview);
  const managesDonations = can(PERMISSIONS.donationsManage);
  const seesCommission = can(PERMISSIONS.dealsCommissionRead);
  const syncsPaymentDueDate = useFeature(PERMISSIONS.propstackPaymentDueDateSync);
  const syncsDealValues = useFeature(PERMISSIONS.propstackDealValuesSync);
  const showsUnmaintainedFields = useFeature(PERMISSIONS.propstackUnmaintainedFields);
  const [activeTab, setActiveTab] = useTabParam(DEAL_TABS, "dealDetails");
  const { currentStepTab } = useOnboardingPractice();
  useEffect(() => {
    if (currentStepTab && (DEAL_TABS as readonly string[]).includes(currentStepTab)) {
      setActiveTab(currentStepTab);
    }
  }, [currentStepTab, setActiveTab]);
  const [form, setForm] = useState<DealForm>(() => dealFormOf(deal, t));
  const [savedForm, setSavedForm] = useState(() => JSON.stringify(dealFormOf(deal, t)));
  const fieldErrors = useMemo(() => dealFormErrors(form, t), [form, t]);
  const [dueDate, setDueDate] = useState(deal.property?.payment_due_date ?? "");
  const [dueDateNote, setDueDateNote] = useState(deal.property?.payment_due_date_note ?? "");
  const [savedDueDate, setSavedDueDate] = useState(deal.property?.payment_due_date ?? "");
  const [savedDueDateNote, setSavedDueDateNote] = useState(
    deal.property?.payment_due_date_note ?? "",
  );
  const [isSaving, setIsSaving] = useState(false);
  const [changedElsewhere, setChangedElsewhere] = useState(false);
  const [createInvoicesConfirmOpen, setCreateInvoicesConfirmOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const formUnsaved = JSON.stringify(form) !== savedForm;
  const dueDateUnsaved = dueDate !== savedDueDate || dueDateNote !== savedDueDateNote;
  const unsaved = formUnsaved || dueDateUnsaved;
  const unsavedGuard = useUnsavedChangesGuard(unsaved);
  const customersQ = useCustomers();
  const companiesQ = useCompanies();
  const employeesQ = useEmployees();
  const createCustomer = useCreateCustomer();
  const save = useSaveDeal(deal.id);
  const approve = useApproveDeal(deal.id);
  const invoiceSettingsQ = useInvoiceSettings();
  const createInvoices = useCreateDealInvoices(deal.id);
  const updateDueDate = useUpdateProperty(deal.property_id ?? "");

  const formUnsavedRef = useRef(formUnsaved);
  const dueDateUnsavedRef = useRef(dueDateUnsaved);
  const savingRef = useRef(false);
  const syncedDealIdRef = useRef(deal.id);
  useEffect(() => {
    formUnsavedRef.current = formUnsaved;
    dueDateUnsavedRef.current = dueDateUnsaved;
  }, [formUnsaved, dueDateUnsaved]);

  const resetFormToDeal = useCallback(() => {
    const fresh = dealFormOf(deal, t);
    setForm(fresh);
    setSavedForm(JSON.stringify(fresh));
  }, [deal, t]);

  const resetDueDateToDeal = useCallback(() => {
    setDueDate(deal.property?.payment_due_date ?? "");
    setDueDateNote(deal.property?.payment_due_date_note ?? "");
    setSavedDueDate(deal.property?.payment_due_date ?? "");
    setSavedDueDateNote(deal.property?.payment_due_date_note ?? "");
  }, [deal]);

  useEffect(() => {
    const isAnotherDeal = deal.id !== syncedDealIdRef.current;
    syncedDealIdRef.current = deal.id;
    let keptEdits = false;

    if (isAnotherDeal || !formUnsavedRef.current) resetFormToDeal();
    else keptEdits = true;

    if (isAnotherDeal || !dueDateUnsavedRef.current) resetDueDateToDeal();
    else keptEdits = true;

    setChangedElsewhere(keptEdits && !savingRef.current);
  }, [deal, resetFormToDeal, resetDueDateToDeal]);

  const result = useMemo(() => calculateDealForm(form), [form]);
  const enabledSides = SIDES.filter((side) => form[side].enabled);
  const sideShareInvalid = (side: CommissionSide) =>
    !result.ok &&
    result.problems.some(
      (problem) =>
        problem.side === side &&
        (problem.problem === "shares_do_not_add_up" || problem.problem === "shares_incomplete"),
    );
  useEffect(() => {
    if (form.notarisedOn.trim() !== "")
      emitOnboardingEvent({ type: "commission_deal_notary_date_set", recordId: deal.id });
  }, [form.notarisedOn, deal.id, emitOnboardingEvent]);
  useEffect(() => {
    if (result.ok)
      emitOnboardingEvent({ type: "commission_deal_financials_valid", recordId: deal.id });
  }, [result.ok, deal.id, emitOnboardingEvent]);
  useEffect(() => {
    if (parseDecimal(form.purchasePrice) !== null)
      emitOnboardingEvent({ type: "commission_deal_purchase_price_set", recordId: deal.id });
  }, [form.purchasePrice, deal.id, emitOnboardingEvent]);
  useEffect(() => {
    const rateSet =
      form.buyer.feeKind === "percent"
        ? parsePercent(form.buyer.rate) !== null
        : parseDecimal(form.buyer.amount) !== null;
    if (rateSet) emitOnboardingEvent({ type: "commission_deal_buyer_rate_set", recordId: deal.id });
  }, [form.buyer.feeKind, form.buyer.rate, form.buyer.amount, deal.id, emitOnboardingEvent]);
  useEffect(() => {
    if (form.buyer.parties.some((party) => party.customerId))
      emitOnboardingEvent({ type: "commission_deal_buyer_payer_set", recordId: deal.id });
  }, [form.buyer.parties, deal.id, emitOnboardingEvent]);
  useEffect(() => {
    if (form.buyer.parties.length > 1 && form.buyer.parties[1]?.customerId)
      emitOnboardingEvent({ type: "commission_deal_buyer_co_payer_added", recordId: deal.id });
  }, [form.buyer.parties, deal.id, emitOnboardingEvent]);
  useEffect(() => {
    const buyerSharesExplicit =
      form.buyer.parties.length > 1 &&
      form.buyer.parties.every((party) => party.customerId && party.share.trim() !== "");
    const buyerShareInvalid = result.problems.some(
      (problem) =>
        problem.side === "buyer" &&
        (problem.problem === "shares_do_not_add_up" || problem.problem === "shares_incomplete"),
    );
    if (buyerSharesExplicit && !buyerShareInvalid)
      emitOnboardingEvent({ type: "commission_deal_buyer_share_set", recordId: deal.id });
  }, [form.buyer.parties, result, deal.id, emitOnboardingEvent]);
  useEffect(() => {
    const firstBuyerParty = form.buyer.parties[0];
    if (firstBuyerParty && parseDecimal(firstBuyerParty.discount) !== null) {
      emitOnboardingEvent({ type: "commission_deal_buyer_discount_amount_set", recordId: deal.id });
    }
  }, [form.buyer.parties, deal.id, emitOnboardingEvent]);
  useEffect(() => {
    const firstBuyerParty = form.buyer.parties[0];
    if (
      firstBuyerParty &&
      parseDecimal(firstBuyerParty.discount) !== null &&
      firstBuyerParty.discountReason.trim() !== ""
    ) {
      emitOnboardingEvent({ type: "commission_deal_buyer_discount_set", recordId: deal.id });
    }
  }, [form.buyer.parties, deal.id, emitOnboardingEvent]);
  useEffect(() => {
    const rateSet =
      form.seller.feeKind === "percent"
        ? parsePercent(form.seller.rate) !== null
        : parseDecimal(form.seller.amount) !== null;
    if (rateSet)
      emitOnboardingEvent({ type: "commission_deal_seller_rate_set", recordId: deal.id });
  }, [form.seller.feeKind, form.seller.rate, form.seller.amount, deal.id, emitOnboardingEvent]);
  useEffect(() => {
    if (form.seller.parties.some((party) => party.customerId))
      emitOnboardingEvent({ type: "commission_deal_seller_payer_set", recordId: deal.id });
  }, [form.seller.parties, deal.id, emitOnboardingEvent]);
  useEffect(() => {
    if (form.handledBy)
      emitOnboardingEvent({ type: "commission_deal_handled_by_set", recordId: deal.id });
  }, [form.handledBy, deal.id, emitOnboardingEvent]);
  useEffect(() => {
    if (!form.ownLead && form.handledBy && form.acquiredBy && form.acquiredBy !== form.handledBy) {
      emitOnboardingEvent({ type: "commission_deal_ownership_split", recordId: deal.id });
    }
  }, [form.ownLead, form.handledBy, form.acquiredBy, deal.id, emitOnboardingEvent]);
  useEffect(() => {
    if (activeTab === "calculation")
      emitOnboardingEvent({ type: "commission_deal_calculation_viewed", recordId: deal.id });
    if (activeTab === "ownership")
      emitOnboardingEvent({ type: "commission_deal_ownership_viewed", recordId: deal.id });
  }, [activeTab, deal.id, emitOnboardingEvent]);
  const dealValuesUnsaved = useMemo(() => {
    const saved = JSON.parse(savedForm) as DealForm;
    return (
      form.notarisedOn !== saved.notarisedOn ||
      form.purchasePrice !== saved.purchasePrice ||
      form.purchasePriceDueDate !== saved.purchasePriceDueDate ||
      form.buyer.feeKind !== saved.buyer.feeKind ||
      form.buyer.rate !== saved.buyer.rate ||
      form.seller.feeKind !== saved.seller.feeKind ||
      form.seller.rate !== saved.seller.rate
    );
  }, [form, savedForm]);
  const reviewLines = useMemo<ReviewLine[]>(() => {
    const lines: ReviewLine[] = [];
    for (const side of SIDES) {
      const formSide = form[side];
      const missing =
        formSide.feeKind === "percent"
          ? parsePercent(formSide.rate) === null
          : parseDecimal(formSide.amount) === null;
      if (missing) {
        lines.push({
          field: `${side}_fee`,
          title: t(`commissionDeals.side.${side}`),
          text: t("commissionDeals.review.missingFee"),
          target: { tab: "dealDetails", anchor: `side-${side}-fee` },
        });
      }
    }
    if (deal.property && !deal.property.payment_due_date && !deal.property.payment_due_date_note) {
      lines.push({
        field: "payment_due_date",
        text: t("commissionDeals.review.missingDueDate"),
        target: { tab: "dealDetails", anchor: "field-due-date" },
      });
    }
    return lines;
  }, [deal, form, t]);

  const [scrollTarget, setScrollTarget] = useState<{ tab: string; id: string } | null>(null);
  useEffect(() => {
    if (!scrollTarget || activeTab !== scrollTarget.tab) return;
    let frames = 0;
    let raf = 0;
    const attempt = () => {
      const el = document.getElementById(scrollTarget.id);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        const flash = [
          "ring-2",
          "ring-brand-hover",
          "ring-offset-4",
          "ring-offset-background",
          "rounded-lg",
        ];
        el.classList.add(...flash);
        window.setTimeout(() => el.classList.remove(...flash), 1800);
        setScrollTarget(null);
        return;
      }
      if (++frames < 60) raf = requestAnimationFrame(attempt);
      else setScrollTarget(null);
    };
    raf = requestAnimationFrame(attempt);
    return () => cancelAnimationFrame(raf);
  }, [scrollTarget, activeTab]);

  const jumpToAnchor = (tab: string, id: string) => {
    setActiveTab(tab);
    setScrollTarget({ tab, id });
  };
  const customerOptions = useMemo<ComboboxOption[]>(
    () =>
      (customersQ.data ?? []).map((customer) => ({
        value: customer.id,
        label: customer.name,
        keywords: [customer.address_city, customer.email].filter(Boolean).join(" "),
      })),
    [customersQ.data],
  );
  const customerName = (customerId: string) =>
    customersQ.data?.find((customer) => customer.id === customerId)?.name;
  const employeeName = (userId: string | null) =>
    employeesQ.data?.find((employee) => employee.id === userId)?.name ??
    employeesQ.data?.find((employee) => employee.id === userId)?.email ??
    t("commissionDeals.bonuses.nobody");
  const companyOptions = useMemo<ComboboxOption[]>(
    () =>
      (companiesQ.data ?? []).map((company) => ({
        value: company.id,
        label: `${company.code} · ${company.name}`,
      })),
    [companiesQ.data],
  );

  const set = (patch: Partial<DealForm>) => setForm((current) => ({ ...current, ...patch }));

  const addCustomer = async (name: string) => {
    const companyId = form.companyId ?? companiesQ.data?.[0]?.id;
    if (!companyId && mayEditAny) throw new Error("No company to file the customer under");
    const customer = await createCustomer.mutateAsync({
      companyId: companyId ?? null,
      isCompany: false,
      name,
    });
    return customer.id;
  };

  const createReferrerFromCrmContact = async (contact: PropstackContactDetails) => {
    if (!contact.name) return;
    const companyId = form.companyId ?? companiesQ.data?.[0]?.id;
    if (!companyId && mayEditAny) throw new Error("No company to file the customer under");
    const customer = await createCustomer.mutateAsync({
      companyId: companyId ?? null,
      isCompany: false,
      name: contact.name,
      email: contact.email,
      crmExternalId: contact.externalId,
    });
    set({ referrerCustomerId: customer.id });
  };

  const runSave = () => {
    const propertyId = deal.property_id;
    const needsDueDateSave = dueDateUnsaved && !!propertyId;
    const needsDealValuesPush =
      dealValuesUnsaved && syncsDealValues && !!deal.property?.external_id;
    const formToSave = form;
    const dueDateToSave = dueDate.trim() === "" ? "" : dueDate;
    const dueDateNoteToSave = dueDateNote.trim();
    const savedFormBeforeSave = savedForm;
    const dealIdAtSave = deal.id;
    const stillOnTheSameDeal = () => syncedDealIdRef.current === dealIdAtSave;

    savingRef.current = true;
    setSavedForm(JSON.stringify(formToSave));

    const noteUntouched =
      deal.note_key !== null && formToSave.note.trim() === readDealNote(deal, t).trim();
    const saveInput = saveInputOf(formToSave);
    if (noteUntouched) {
      saveInput.deal.note = null;
      saveInput.deal.note_key = deal.note_key;
      saveInput.deal.note_params = deal.note_params;
    }

    const sequence = (async () => {
      try {
        await save.mutateAsync({ ...saveInput, complete: result.ok });
      } catch (error) {
        if (stillOnTheSameDeal()) setSavedForm(savedFormBeforeSave);
        throw error;
      }
      emitOnboardingEvent({
        type: "commission_deal_saved",
        recordId: deal.id,
        data: { ready: result.ok },
      });

      let pushedToCrm: boolean | null = null;
      let reason = "";
      let dueDateError = "";

      if (needsDueDateSave) {
        try {
          await updateDueDate.mutateAsync({
            payment_due_date: dueDateToSave === "" ? null : dueDateToSave,
            payment_due_date_note: dueDateNoteToSave === "" ? null : dueDateNoteToSave,
            payment_due_date_source: "hub",
          });
          if (stillOnTheSameDeal()) {
            setDueDate(dueDateToSave);
            setDueDateNote(dueDateNoteToSave);
            setSavedDueDate(dueDateToSave);
            setSavedDueDateNote(dueDateNoteToSave);
          }
        } catch (error) {
          dueDateError = error instanceof Error ? error.message : String(error);
        }

        if (dueDateError === "" && syncsPaymentDueDate) {
          try {
            await pushDueDateToCrm(propertyId);
            pushedToCrm = true;
          } catch (error) {
            pushedToCrm = false;
            reason = error instanceof Error ? error.message : String(error);
          }
        }
      }

      if (needsDealValuesPush) {
        try {
          await pushDealValuesToCrm(deal.id);
          if (pushedToCrm !== false) pushedToCrm = true;
        } catch (error) {
          const dealValuesReason = error instanceof Error ? error.message : String(error);
          pushedToCrm = false;
          reason = reason ? `${reason}; ${dealValuesReason}` : dealValuesReason;
        }
      }

      return { pushedToCrm, reason, dueDateError };
    })();

    const willSyncToCrm = (needsDueDateSave && syncsPaymentDueDate) || needsDealValuesPush;
    setIsSaving(true);
    toast.promise(sequence, {
      loading: t(
        willSyncToCrm
          ? "commissionDeals.actions.savingAndSyncing"
          : "commissionDeals.actions.saving",
      ),
      success: (outcome) => {
        if (outcome.dueDateError !== "") {
          return t("commissionDeals.actions.savedButDueDateFailed", {
            error: errorText(outcome.dueDateError),
          });
        }
        if (outcome.pushedToCrm === true) return t("commissionDeals.actions.savedAndSynced");
        if (outcome.pushedToCrm === false) {
          return t("commissionDeals.actions.savedButNotInCrm", {
            reason: errorText(outcome.reason),
          });
        }
        return t("commissionDeals.actions.saved");
      },
      error: (error) => t("commissionDeals.actions.saveFailed", { error: errorText(error) }),
    });
    sequence.finally(() => {
      savingRef.current = false;
      setIsSaving(false);
    });
  };

  const runApprove = () => {
    const promise = approve.mutateAsync(undefined);
    promise
      .then(() => emitOnboardingEvent({ type: "commission_deal_approved", recordId: deal.id }))
      .catch(() => {
        // Already reported by toast.promise below; nothing further to do here.
      });
    toast.promise(promise, {
      loading: t("commissionDeals.actions.approving"),
      success: t("commissionDeals.actions.approved"),
      error: (error) => t("commissionDeals.actions.approveFailed", { error: errorText(error) }),
    });
  };

  const createInvoicesConfirmKey = invoiceSettingsQ.data?.require_accounting_check
    ? "commissionDeals.actions.createInvoicesConfirmDescChecked"
    : invoiceSettingsQ.data?.finalise_in_lexware === false
      ? "commissionDeals.actions.createInvoicesConfirmDescDraft"
      : "commissionDeals.actions.createInvoicesConfirmDesc";

  const runCreateInvoices = () => {
    let invoices;
    try {
      invoices = invoiceInputsOf(deal, result);
    } catch (error) {
      toast.error(t("commissionDeals.actions.createInvoicesFailed", { error: errorText(error) }));
      return;
    }
    const promise = createInvoices.mutateAsync(invoices);
    promise
      .then(() =>
        emitOnboardingEvent({ type: "commission_deal_invoices_created", recordId: deal.id }),
      )
      .catch(() => {
        // Already reported by toast.promise below; nothing further to do here.
      });
    toast.promise(promise, {
      loading: t("commissionDeals.actions.creatingInvoices"),
      success: t("commissionDeals.actions.invoicesCreated"),
      error: (error) =>
        t("commissionDeals.actions.createInvoicesFailed", { error: errorText(error) }),
    });
  };

  const runDiscard = () => {
    setDiscardConfirmOpen(false);
    resetFormToDeal();
    resetDueDateToDeal();
    setChangedElsewhere(false);
  };

  const showSave = mayEdit;
  const showApprove =
    mayApprove &&
    deal.status !== "approved" &&
    deal.status !== "invoiced" &&
    deal.status !== "settled";
  const showCreateInvoices = mayApprove && deal.status === "approved" && result.ok;
  const hasFieldErrors = Object.keys(fieldErrors).length > 0;
  const saveDisabled = isSaving || !unsaved || hasFieldErrors;
  const discardDisabled = isSaving || createCustomer.isPending;
  const approveDisabled = isSaving || approve.isPending || unsaved || deal.status !== "ready";
  const createInvoicesDisabled = isSaving || createInvoices.isPending || unsaved;

  const primaryAction =
    deal.status === "incomplete" && showSave
      ? "save"
      : (unsaved || isSaving) && showSave
        ? "save"
        : showCreateInvoices
          ? "createInvoices"
          : showApprove
            ? "approve"
            : showSave
              ? "save"
              : null;
  const secondaryActions = (["save", "approve", "createInvoices"] as const).filter(
    (action) =>
      action !== primaryAction &&
      ((action === "save" && showSave) ||
        (action === "approve" && showApprove) ||
        (action === "createInvoices" && showCreateInvoices)),
  );
  const hasPropstackLink = !!deal.property?.external_id;
  const showMoreMenu = secondaryActions.length > 0 || hasPropstackLink;

  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <DealPropertyThumbnail url={deal.property?.cover_image_url ?? null} />
        <div>
          <h1 data-focus="record" className="text-2xl font-semibold tracking-tight text-foreground">
            {deal.property?.name ?? deal.property_label ?? t("commissionDeals.sale.title")}
          </h1>
          {deal.property_label && (
            <p className="text-sm text-muted-foreground">
              {deal.property ? (
                <Link
                  to="/properties/$code"
                  params={{ code: deal.property.code }}
                  className="hover:underline"
                >
                  {deal.property_label}
                </Link>
              ) : (
                deal.property_label
              )}
            </p>
          )}
        </div>
      </div>
      <div className="@container mt-4">
        <div className="flex flex-col items-start gap-3 @[640px]:flex-row @[640px]:flex-wrap @[640px]:items-start @[640px]:justify-between">
          <div className="flex flex-wrap items-start gap-3">
            <div data-focus="status">
              <DealStatusStepper status={deal.status} />
            </div>
            {unsaved && (
              <span className="text-sm text-muted-foreground">
                {t("commissionDeals.actions.unsaved")}
              </span>
            )}
          </div>
          <div className="flex w-full flex-wrap items-center gap-3 @[640px]:w-auto">
            {unsaved && (
              <Button
                variant="outline"
                className="flex-1 shadow-none @[640px]:flex-initial"
                onClick={() => setDiscardConfirmOpen(true)}
                disabled={discardDisabled}
              >
                {t("common.unsavedChanges.discard")}
              </Button>
            )}
            {showMoreMenu && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="flex-1 shadow-none @[640px]:flex-initial">
                    <MoreHorizontal className="size-4" />
                    {t("commissionDeals.actions.more")}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-auto min-w-48 [&_[role=menuitem]]:whitespace-nowrap"
                >
                  {secondaryActions.includes("save") && (
                    <DropdownMenuItem
                      data-tour="commission-save"
                      className="cursor-pointer"
                      disabled={saveDisabled}
                      onSelect={runSave}
                    >
                      {t("commissionDeals.actions.save")}
                    </DropdownMenuItem>
                  )}
                  {secondaryActions.includes("approve") && (
                    <DropdownMenuItem
                      data-tour="commission-approve"
                      className="cursor-pointer"
                      disabled={approveDisabled}
                      onSelect={runApprove}
                    >
                      <Check className="size-4" /> {t("commissionDeals.actions.approve")}
                    </DropdownMenuItem>
                  )}
                  {secondaryActions.includes("createInvoices") && (
                    <DropdownMenuItem
                      data-tour="commission-create-invoices"
                      className="cursor-pointer"
                      disabled={createInvoicesDisabled}
                      onSelect={() => setCreateInvoicesConfirmOpen(true)}
                    >
                      <Check className="size-4" /> {t("commissionDeals.actions.createInvoices")}
                    </DropdownMenuItem>
                  )}
                  {secondaryActions.length > 0 && hasPropstackLink && <DropdownMenuSeparator />}
                  {hasPropstackLink && deal.property?.external_id && (
                    <DropdownMenuItem asChild className="cursor-pointer">
                      <a
                        href={propstackUnitUrl(deal.property.external_id)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <ExternalLink className="size-4" />{" "}
                        {t("commissionDeals.actions.openInPropstack")}
                      </a>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {primaryAction === "save" && (
              <Button
                data-tour="commission-save"
                className="flex-1 shadow-none @[640px]:flex-initial"
                onClick={runSave}
                disabled={saveDisabled}
              >
                {isSaving ? t("commissionDeals.actions.saving") : t("commissionDeals.actions.save")}
              </Button>
            )}
            {primaryAction === "approve" && (
              <Button
                data-tour="commission-approve"
                className="flex-1 shadow-none @[640px]:flex-initial"
                onClick={runApprove}
                disabled={approveDisabled}
              >
                <Check className="size-4" />
                {approve.isPending
                  ? t("commissionDeals.actions.approving")
                  : t("commissionDeals.actions.approve")}
              </Button>
            )}
            {primaryAction === "createInvoices" && (
              <Button
                data-tour="commission-create-invoices"
                className="flex-1 shadow-none @[640px]:flex-initial"
                onClick={() => setCreateInvoicesConfirmOpen(true)}
                disabled={createInvoicesDisabled}
              >
                <Check className="size-4" />
                {createInvoices.isPending
                  ? t("commissionDeals.actions.creatingInvoices")
                  : t("commissionDeals.actions.createInvoices")}
              </Button>
            )}
          </div>
        </div>
      </div>
      <AlertDialog
        open={discardConfirmOpen && unsaved && !discardDisabled}
        onOpenChange={setDiscardConfirmOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("common.unsavedChanges.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("commissionDeals.actions.discardConfirmBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.unsavedChanges.continueEditing")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={runDiscard}
              className={buttonVariants({ variant: "destructive" })}
            >
              {t("common.unsavedChanges.discard")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={createInvoicesConfirmOpen} onOpenChange={setCreateInvoicesConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("commissionDeals.actions.createInvoicesConfirmTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>{t(createInvoicesConfirmKey)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t("commissionDeals.actions.createInvoicesConfirmCancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setCreateInvoicesConfirmOpen(false);
                runCreateInvoices();
              }}
            >
              {t("commissionDeals.actions.createInvoicesConfirmAction")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {unsaved && mayApprove && result.ok && deal.status !== "approved" && (
        <p className="mt-2 text-right text-xs text-muted-foreground">
          {t("commissionDeals.actions.saveFirst")}
        </p>
      )}
      {unsaved && mayApprove && result.ok && deal.status === "approved" && (
        <p className="mt-2 text-right text-xs text-muted-foreground">
          {t("commissionDeals.actions.saveFirstBeforeInvoices")}
        </p>
      )}

      <div className="mt-4">
        <CrmChangesCard deal={deal} />
        {showsUnmaintainedFields && <UnmaintainedCrmFieldsCard deal={deal} />}
      </div>

      {changedElsewhere && (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-border bg-muted/40 p-4 text-sm text-foreground">
          <Info className="mt-0.5 size-5 shrink-0 text-brand" />
          <p className="min-w-0 flex-1">{t("commissionDeals.actions.changedElsewhere")}</p>
        </div>
      )}

      {deal.status === "approved" && deal.approved_at && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {t("commissionDeals.actions.approvedNote", {
            name: employeeName(deal.approved_by),
            when: formatDateTime(deal.approved_at),
          })}
        </div>
      )}

      {deal.status === "invoiced" && (
        <p className="mt-4 text-sm text-muted-foreground">
          {t(
            invoiceSettingsQ.data?.require_accounting_check
              ? "commissionDeals.actions.invoicedCheckNote"
              : "commissionDeals.actions.invoicedLexwareNote",
          )}{" "}
          <Link
            to="/outgoing-invoices"
            className="font-medium text-brand-dark underline-offset-4 hover:underline"
          >
            {t("commissionDeals.actions.invoicedLexwareNoteLink")}
          </Link>
        </p>
      )}

      <div className="@container mt-6">
        <div className="grid gap-6 @[1024px]:grid-cols-[minmax(0,1fr)_400px]">
          <Tabs
            data-focus="facts"
            value={activeTab}
            onValueChange={setActiveTab}
            orientation="vertical"
            className="order-last rounded-xl border border-border bg-card @[1024px]:order-none @[1024px]:flex"
          >
            <TabsList className="h-auto w-full flex flex-row flex-wrap justify-start gap-1 bg-transparent p-2 @[1024px]:w-48 @[1024px]:shrink-0 @[1024px]:flex-col @[1024px]:items-stretch @[1024px]:justify-start @[1024px]:border-r @[1024px]:border-border @[1024px]:bg-muted/30">
              {DEAL_TABS.map((tab) => (
                <TabsTrigger
                  key={tab}
                  value={tab}
                  data-tour={
                    tab === "calculation"
                      ? "commission-calculation-tab"
                      : tab === "ownership"
                        ? "commission-ownership-tab"
                        : undefined
                  }
                  className="justify-start rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground @[1024px]:w-full data-[state=active]:bg-brand-tint data-[state=active]:text-brand-dark data-[state=active]:shadow-none"
                >
                  {t(DEAL_TAB_LABEL_KEY[tab])}
                </TabsTrigger>
              ))}
            </TabsList>

            <div className="min-w-0 flex-1 p-5">
              <TabsContent value="dealDetails" className="mt-0 space-y-6">
                {!mayEditFinancials && deal.status === "invoiced" && (
                  <div className="flex items-start gap-3 rounded-xl border border-warning/40 bg-warning-soft p-4 text-sm text-warning">
                    <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0" />
                    <p className="min-w-0 flex-1">
                      {t("commissionDeals.actions.financialsLockedNote")}
                    </p>
                  </div>
                )}
                <div className="@container grid gap-3 @lg:grid-cols-3">
                  {companyOptions.length > 1 && (
                    <Field className="space-y-1.5 @lg:col-span-3">
                      <Label>{t("commissionDeals.sale.company")}</Label>
                      <Combobox
                        value={form.companyId}
                        onValueChange={(companyId) => set({ companyId })}
                        options={companyOptions}
                        disabled={!mayEditFinancials}
                        clearable
                      />
                    </Field>
                  )}
                  <Field
                    id="field-notarised-on"
                    data-tour="commission-notarised-on"
                    className="space-y-1.5"
                  >
                    <Label>{t("commissionDeals.sale.notarisedOn")}</Label>
                    <DatePicker
                      value={form.notarisedOn}
                      onChange={(value) => set({ notarisedOn: value })}
                      disabled={!mayEditFinancials}
                    />
                    {fieldErrors.notarisedOn && (
                      <p role="alert" className="text-xs text-destructive">
                        {fieldErrors.notarisedOn}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {t("commissionDeals.sale.notarisedOnHint")}
                    </p>
                  </Field>
                  <Field
                    id="field-purchase-price"
                    data-tour="commission-purchase-price"
                    className="space-y-1.5"
                  >
                    <Label>{t("commissionDeals.sale.price")}</Label>
                    <AmountInput
                      kind="money"
                      hideProblem
                      value={form.purchasePrice}
                      onValueChange={(next) => set({ purchasePrice: next })}
                      placeholder={t("amountField.priceExample")}
                      disabled={!mayEditFinancials}
                      aria-invalid={Boolean(fieldErrors.purchasePrice)}
                    />
                    {fieldErrors.purchasePrice && (
                      <p role="alert" className="text-xs text-destructive">
                        {fieldErrors.purchasePrice}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {t("commissionDeals.sale.priceHint")}
                    </p>
                  </Field>
                  <Field id="field-purchase-price-due-date" className="space-y-1.5">
                    <Label>{t("commissionDeals.sale.purchasePriceDueDate")}</Label>
                    <DatePicker
                      value={form.purchasePriceDueDate}
                      onChange={(value) => set({ purchasePriceDueDate: value })}
                      disabled={!mayEditFinancials}
                    />
                    {fieldErrors.purchasePriceDueDate && (
                      <p role="alert" className="text-xs text-destructive">
                        {fieldErrors.purchasePriceDueDate}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {t("commissionDeals.sale.purchasePriceDueDateHint")}
                    </p>
                  </Field>
                  <Field id="field-vat" className="space-y-1.5">
                    <Label>{t("commissionDeals.sale.vat")}</Label>
                    <AmountInput
                      kind="percent"
                      limits={{ maxDecimals: 3 }}
                      hideProblem
                      value={form.vatRate}
                      onValueChange={(next) => set({ vatRate: next })}
                      disabled={!mayEditFinancials}
                      aria-invalid={Boolean(fieldErrors.vatRate)}
                    />
                    {fieldErrors.vatRate && (
                      <p role="alert" className="text-xs text-destructive">
                        {fieldErrors.vatRate}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {t("commissionDeals.sale.vatHint")}
                    </p>
                  </Field>
                  {deal.property_id && (
                    <>
                      <Field id="field-due-date" className="space-y-1.5">
                        <Label>{t("commissionDeals.sale.dueDate")}</Label>
                        <DatePicker
                          value={dueDate}
                          onChange={setDueDate}
                          disabled={!mayEditFinancials}
                        />
                        <p className="text-xs text-muted-foreground">
                          {t("commissionDeals.sale.dueDateHint")}
                        </p>
                        {dueDateNote.trim() !== "" && dueDate.trim() === "" && (
                          <p className="text-xs text-muted-foreground">
                            {t("commissionDeals.sale.dueDateRedundantHint")}
                          </p>
                        )}
                      </Field>
                      <Field className="space-y-1.5 @lg:col-span-2">
                        <Label>{t("commissionDeals.sale.dueDateNote")}</Label>
                        <Input
                          value={dueDateNote}
                          onChange={(event) => setDueDateNote(event.target.value)}
                          placeholder={t("commissionDeals.sale.dueDateNotePlaceholder")}
                          disabled={!mayEditFinancials}
                        />
                        <p className="text-xs text-muted-foreground">
                          {t("commissionDeals.sale.dueDateNoteHint")}
                        </p>
                        {dueDate.trim() !== "" && (
                          <p className="text-xs text-muted-foreground">
                            {t("commissionDeals.sale.dueDateNoteRedundantHint")}
                          </p>
                        )}
                      </Field>
                    </>
                  )}
                  <Field className="space-y-1.5 @lg:col-span-3">
                    <Label>{t("commissionDeals.sale.note")}</Label>
                    <Textarea
                      rows={2}
                      value={form.note}
                      onChange={(event) => set({ note: event.target.value })}
                      aria-invalid={Boolean(fieldErrors.note)}
                      disabled={!mayEditFinancials}
                    />
                    {fieldErrors.note && (
                      <p role="alert" className="text-xs text-destructive">
                        {fieldErrors.note}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {t("commissionDeals.sale.noteHint")}
                    </p>
                  </Field>
                </div>

                <div className="rounded-xl border border-border bg-card p-5">
                  <h3 className="text-sm font-semibold text-foreground">
                    {t("commissionDeals.side.cardTitle")}
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("commissionDeals.side.cardHint")}
                  </p>

                  <div className="mt-4">
                    <Label className="text-xs font-semibold text-foreground">
                      {t("commissionDeals.side.step1")}
                    </Label>
                    <div className="@container mt-2">
                      <div className="grid gap-3 @sm:grid-cols-2">
                        {SIDES.map((side) => (
                          <PayerToggleCard
                            key={side}
                            side={side}
                            enabled={form[side].enabled}
                            onToggle={(enabled) => set({ [side]: { ...form[side], enabled } })}
                            disabled={!mayEditFinancials}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {enabledSides.length > 0 ? (
                    <div className="mt-5 space-y-5">
                      {enabledSides.map((side) => (
                        <div key={side} className="border-t border-border pt-5">
                          <SideCard
                            side={side}
                            value={form[side]}
                            onChange={(next) => set({ [side]: next })}
                            customerOptions={customerOptions}
                            createCustomer={addCustomer}
                            errors={sideErrorsOf(fieldErrors, side)}
                            disabled={!mayEditFinancials}
                            shareInvalid={sideShareInvalid(side)}
                            onDiscountReasonLeft={
                              side === "buyer" &&
                              parseDecimal(form.buyer.parties[0]?.discount ?? "") !== null
                                ? () =>
                                    emitOnboardingEvent({
                                      type: "commission_deal_buyer_discount_set",
                                      recordId: deal.id,
                                    })
                                : undefined
                            }
                            stepLabelSuffix={
                              enabledSides.length > 1
                                ? t(`commissionDeals.side.${side}`)
                                : undefined
                            }
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-4 border-t border-border pt-4 text-xs text-muted-foreground">
                      {t("commissionDeals.side.noPayerSelected")}
                    </p>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="ownership" className="mt-0">
                <DealFactsCard
                  form={form}
                  onChange={set}
                  customerOptions={customerOptions}
                  disabled={!mayEdit}
                  assignsBrokers={mayEditAny}
                  onJumpToField={jumpToAnchor}
                  property={deal.property}
                  customers={customersQ.data ?? []}
                  onLinkReferrerFromCrm={(customerId) => set({ referrerCustomerId: customerId })}
                  onCreateReferrerFromCrm={createReferrerFromCrmContact}
                />
              </TabsContent>

              <TabsContent value="calculation" className="mt-0 space-y-6">
                <DealCostsCard
                  costs={form.costs}
                  onChange={(costs) => set({ costs })}
                  disabled={!mayEdit}
                  costsClosed={form.costsClosed}
                  onJumpToField={jumpToAnchor}
                  errors={fieldErrors}
                />
                {seesCommission && (
                  <DraftInvoicePreviewTeaser
                    result={result}
                    customerName={customerName}
                    onViewPreview={() => setActiveTab("invoices")}
                  />
                )}
              </TabsContent>

              <TabsContent value="invoices" className="mt-0 space-y-6">
                <DealInvoicesCard deal={deal} />
                {seesCommission && (
                  <div>
                    <h2 className="text-base font-semibold text-foreground">
                      {t("commissionDeals.drafts.title")}
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t("commissionDeals.drafts.hint")}
                    </p>
                    <div className="mt-4">
                      <DraftInvoices
                        result={result}
                        customerName={customerName}
                        onJumpToField={mayEditFinancials ? jumpToAnchor : undefined}
                        invoiced={deal.status === "invoiced"}
                      />
                    </div>
                  </div>
                )}
              </TabsContent>
            </div>
          </Tabs>

          <aside className="space-y-4 @[1024px]:sticky @[1024px]:top-4 @[1024px]:self-start">
            {seesCommission && (
              <DealCommissionOverviewCard
                result={result}
                customerName={customerName}
                onJumpToField={mayEditFinancials ? jumpToAnchor : undefined}
                invoiced={deal.status === "invoiced"}
                reviewLines={mayEditFinancials ? reviewLines : EMPTY_REVIEW_LINES}
              />
            )}
            {suggestsBonuses && deal.status !== "settled" && (
              <BonusSuggestionsCard
                deal={deal}
                unsavedChanges={unsaved}
                onJumpToField={jumpToAnchor}
              />
            )}
            {suggestsReferrerBonuses && deal.status !== "settled" && (
              <div data-focus="referrer-bonus">
                <DealReferrerBonusCard deal={deal} unsavedChanges={unsaved} />
              </div>
            )}
            {managesDonations && deal.status !== "settled" && (
              <div data-focus="donation">
                <DealDonationCard deal={deal} unsavedChanges={unsaved} />
              </div>
            )}
          </aside>
        </div>
      </div>
      <UnsavedChangesGuard guard={unsavedGuard} />
    </>
  );
}
