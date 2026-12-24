import { AmountInput } from "@/components/ui/amount-input";
import {
  amountProblem,
  amountProblemMessageKey,
  type AmountKind,
  type AmountLimits,
} from "@/lib/data/amount-problem";
import { formatDecimalInput, parseDecimalText, parsePercentText } from "@/lib/data/decimal-input";
import { getRouteApi, Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  forwardRef,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BellRing,
  ChevronLeft,
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCheck,
  ChevronRight,
  CircleCheck,
  ExternalLink,
  Loader2,
  MailQuestion,
  MessageCircleQuestion,
  Pencil,
  Bookmark,
  Plus,
  Search,
  Send,
  TriangleAlert,
  Undo2,
  Wand2,
  X,
  Link2,
  Info,
} from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/lib/auth";
import { PERMISSIONS } from "@/config/permissions";
import { usePaymentRight } from "@/lib/payment-right";
import { useEmitOnboardingEvent } from "@/kit/components/onboarding";
import { useOnboardingPractice } from "@/kit/onboarding/practice-context";
import {
  PRACTICE_INVOICE_TASK_ID,
  practiceInvoiceAmountIsWrong,
} from "@/features/onboarding-practice/practice-invoice-task";
import { demoCompanyAndPropertyCodes } from "@/features/onboarding-practice/practice-placeholder-values";
import { documentUpdatedEventData } from "@/features/onboarding-practice/document-updated-event";
import { runTransactionMatching } from "@/lib/api/matching.functions";
import { invalidateMatchState } from "@/data/shared";
import { PaymentRightNotice } from "@/components/bank/payment-right-notice";
import { CloseRemainderButton } from "@/components/bank/close-remainder";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Combobox } from "@/components/ui/combobox";
import { BusinessLineField } from "./BusinessLineField";
import {
  LexofficeDocumentSyncCard,
  lexwareVoucherUrl,
} from "@/components/documents/lexoffice-document-sync-card";
import { FilingFailureCard } from "@/components/documents/filing-failure-card";
import { LinkedDocuments } from "@/components/documents/linked-documents";
import { PingDialog, PingNotice, usePingRecipients } from "@/components/documents/ping-button";
import { useShellLeafLabel } from "@/kit/components/shell";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  useUnlinkMatch,
  useCloseInvoiceRemainder,
  useReopenInvoiceRemainder,
  ACTING_AS_NONE,
  useAddNote,
  useApplyAssignmentRules,
  useArchiveDocument,
  useAssignmentRuleCandidates,
  useAssignmentRules,
  useDocument,
  useBankAccounts,
  useDocumentMatches,
  useDocumentHistory,
  useDocumentsFacets,
  useCostAnalysisCategories,
  useCancelPaymentOrder,
  useClearNotRelevant,
  useConfirmMatch,
  useActingCapabilities,
  useCompanies,
  useInitiatePayment,
  useAddSupplierBankAccount,
  useInvoiceBankAccounts,
  useSupplier,
  useLinkInvoiceBankAccount,
  useSuppliers,
  useProperties,
  usePaymentOrders,
  usePropertyCompanies,
  useRejectMatch,
  useResolveApprovalRule,
  useResolvedRules,
  useSetNotRelevant,
  useSoftDeleteDocument,
  useSupplierBankAccounts,
  useUnarchiveDocument,
  useUpdateDocument,
  useProcessingLogForDocument,
  useFeature,
  useApprovalSettings,
  useFilingSuccess,
} from "@/data";
import { resolveCostCentre, type CostCentre } from "@/lib/data/cost-centre";
import {
  releasesPaymentLink,
  UnlinkMatchButton,
  type UnlinkMatchLabels,
} from "@/kit/components/invoice-payment-link";
import { backwardsTargets } from "@/kit/components/invoice-workflow";
import {
  COMPANY_WITHOUT,
  APPROVAL_TERMINAL_STATUSES,
  SOURCE_META,
  WORKFLOW_ORDER,
  matchingStatus,
  isOpenSuggestion,
  approvalActionLabelDe,
  approvalQueryTarget,
  discountOpportunity,
  errorText,
  fieldChangeDe,
  fieldSourceKey,
  formatDate,
  formatDateTime,
  formatEUR,
  formatMoney,
  formatIBAN,
  formatSignedEUR,
  isIncomingInvoice,
  isDirectDebit,
  documentTypeKey,
  documentTypeReadableFallback,
  nextLegalActions,
  parseDecimalInput,
  type ApprovalAction,
  type ApprovalActionId,
  workflowLabelDe,
  paymentReasons,
  FIELD_LABEL_DE,
} from "@/lib/data/format";
import {
  checkReasonsDetail,
  checkCard,
  detailFailed,
  GATE_DETAIL_FIELD,
  validationDetail,
  validationFlat,
  VALIDATION_GATES,
} from "./checks";
import { ibanChecksumOk } from "./recheck";
import { NewCategoryDialog } from "@/components/categories/new-category-dialog";
import {
  ConfirmationCard,
  FrontChecklist,
  type ConfirmationCardConfirmInput,
  type ConfirmationCardLabels,
  type FrontChecklistGate,
  type FrontChecklistHistoryEntry,
  type FrontChecklistLabels,
} from "@/kit/components/invoice-detail";
import {
  ALL_CHECKED_HISTORY_TYPE,
  type CheckStatus,
  type CheckSureness,
  type ReceiptCheckKey,
} from "@/kit/lib";

import { useTranslation, tDe, Trans } from "@/lib/i18n";
import { useTabParam } from "@/lib/use-tab-param";
import {
  DocumentTypeBadge,
  ChannelBadge,
  ConfidenceDot,
  ConfidencePill,
  WorkflowBadge,
} from "@/components/documents/badges";
import { MatchingBadge, MatchStatusBadge } from "@/components/bank/badges";
import { MatchScoreBreakdown } from "@/components/bank/match-score";
import { CopyButton } from "@/components/documents/copy-button";
import {
  ActionButtons,
  HeaderNotes,
  IconMenu,
  InfoTip,
  InfoTipButton,
  LabelledSelect,
  ReviewCard,
  WorkflowLadder,
} from "@/kit/ui";
import type {
  WorkflowLadderLinkComponent,
  WorkflowLadderLinkProps,
  WorkflowLadderStep,
} from "@/kit/ui";
import { AccountChips, type AccountChip } from "@/components/suppliers/account-chips";
import { BankAccountDialog } from "@/components/suppliers/bank-account-dialog";
import { FactList } from "@/components/records/fact-list";
import { PaymentAccounts } from "@/components/suppliers/payment-account-summary";
import { DocumentPreview } from "@/components/documents/document-preview";
import { SplitOriginNote } from "@/components/documents/split-origin-note";
import { ErrorState } from "@/components/documents/query-states";
import { isDocumentBeingRead } from "@/lib/data/document-reading";
import { NewRuleDialog } from "@/components/assignment/new-rule-dialog";
import type {
  AssignmentRule,
  Document,
  CostAnalysisCategory,
  ChainPerson,
  Confidence,
  Supplier,
  RuleTarget,
  WorkflowStatus,
} from "@/lib/data/types";
import { INCOME_TAX_TREATMENTS, VAT_SPECIAL_CASES, VAT_TREATMENTS } from "@/lib/data/types";
import { pageTitle } from "@/config/brand";
import { pickListSearch } from "@/lib/documents-list-search";

import {
  APPROVAL_HISTORY_TYPES,
  AUTO_STEPS,
  CHAIN_ACTION_IDS,
  CORRECTABLE_STATUSES,
  LADDER_THEME,
  MATCHING_ANCHOR,
  AMOUNTS_ANCHOR,
  PARTICIPANTS_ANCHOR,
  CONFIRMATION_ANCHOR,
  FIELD_JUMPTARGET,
  SUPPLIER_ANCHOR,
  TRANSFER_ANCHOR,
  INVOICEDATA_ANCHOR,
  REVIEW_ANCHOR,
  HEADER_NOTE_COUNT,
  NOTES_ANCHOR,
  QUERY_ANCHOR,
} from "./config";
import { historyBasis, historyTypeLabel, historyRows, historyExtra } from "./history";
import { OutgoingBanner } from "./OutgoingFlag";
import { numberProblem } from "./number-problem";
import { dateProblems } from "./date-problem";
import { FieldErrorText } from "@/components/ui/form-field";
import { documentRechecked } from "./recheck";
import { withoutChecks, checkReasonsDisplay, checkLabelDe } from "./checks";
import { ReviewBadge } from "./ReviewChip";
import { SideBySide } from "./SideBySide";
import { WorkflowHistoryList } from "./WorkflowHistoryList";

// The page is portable (see PORTING.md) and must not import the Route object from the route
// file, which imports it back -- getRouteApi is TanStack Router's own decoupling for exactly
// this. The route path string is the one thing that has to match the host repo's route file.
const route = getRouteApi("/incoming-invoices/$nr");

/**
 * The list state to return to. Empty when the invoice was opened from somewhere other than the
 * list (a dashboard tile, a bank transaction, a pasted link), which just means the back link goes
 * to the plain, unfiltered list.
 */
function useListSearch() {
  return pickListSearch(route.useSearch());
}

export function DocumentDetailPage() {
  const { nr } = route.useParams();
  const { t } = useTranslation();
  const listSearch = useListSearch();
  const { data: doc, isLoading, isError, error, refetch } = useDocument(nr);
  // The URL carries the row id; the breadcrumb should carry something a person recognises.
  useShellLeafLabel(doc ? (doc.invoice_number ?? doc.issuer ?? null) : null);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-6 lg:grid-cols-[minmax(320px,420px)_1fr]">
          <Skeleton className="h-[520px] rounded-xl" />
          <div className="space-y-4">
            <Skeleton className="h-48 rounded-xl" />
            <Skeleton className="h-48 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return <ErrorState error={error} onRetry={() => refetch()} />;
  }

  if (doc && isDocumentBeingRead(doc)) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">{doc.issuer}</h1>
          <p className="mt-1 flex items-center gap-2 text-base font-medium text-foreground">
            <Loader2 aria-hidden className="size-4 animate-spin text-muted-foreground" />
            {t("documents.detail.readingTitle")}
          </p>
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(320px,420px)_1fr]">
          <Skeleton className="h-[520px] rounded-xl" />
          <div className="space-y-4">
            <Skeleton className="h-48 rounded-xl" />
            <Skeleton className="h-48 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="mx-auto max-w-md py-20 text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("documents.detail.notFoundTitle")}
        </h1>
        <p className="mt-2 text-base text-muted-foreground">
          {t("documents.detail.notFoundBody", { nr })}
        </p>
        <Button asChild className="mt-6">
          <Link to="/incoming-invoices" search={listSearch}>
            {t("documents.detail.toOverview")}
          </Link>
        </Button>
      </div>
    );
  }

  return <DocumentDetail key={doc.id} doc={doc} />;
}

// Editierbare Felder als String-Formular (Inputs liefern Strings).
type FormState = {
  issuer: string;
  issuer_address: string;
  invoice_number: string;
  order_number: string;
  document_date: string;
  // Enterable by hand, and only by hand. The pipeline extracts no due date at all: there is not a
  // single `faelligkeit` key in any `extracted` blob in this database. Without this field
  // invoices.due_date stayed null on all 433 receipts, and Offene Posten's "Fällig" column was a
  // column of dashes on the screen whose whole job is "which of these is late".
  due_date: string;
  service_date: string;
  service_period_from: string;
  service_period_to: string;
  amount_net: string;
  vat_rate: string;
  vat_amount: string;
  amount_gross: string;
  currency: string;
  company_code: string;
  property_code: string;
  // ONE category, picked from the real BWA taxonomy (bwa_categories, migration 0030) — not free
  // text. cost_category still exists in the schema as a legacy mirror the rule engine also
  // reads/writes (RuleTarget stays "cost_category"), but it is never edited directly anymore:
  // speichern() derives it automatically from whichever category is chosen here.
  category_id: string;
  business_line_id: string;
  service_description: string;
  recipient_name: string;
  recipient_address: string;
  customer_number: string;
  payment_reference: string;
  payment_method: string;
  tax_note: string;
  vat_deductible_pct: string;
  vat_special_case: string;
  income_tax_treatment: string;
};

function formFromDocument(b: Document): FormState {
  const s = (v: string | null) => v ?? "";
  const n = (v: number | null) => (v == null ? "" : formatDecimalInput(v, 2));
  return {
    issuer: s(b.issuer),
    issuer_address: s(b.issuer_address),
    invoice_number: s(b.invoice_number),
    order_number: s(b.order_number),
    document_date: s(b.document_date),
    due_date: s(b.due_date),
    service_date: s(b.service_date),
    service_period_from: s(b.service_period_from),
    service_period_to: s(b.service_period_to),
    amount_net: n(b.amount_net),
    vat_rate: n(b.vat_rate),
    vat_amount: n(b.vat_amount),
    amount_gross: n(b.amount_gross),
    currency: s(b.currency),
    company_code: s(b.company_code),
    property_code: b.is_overhead ? OVERHEAD : s(b.property_code),
    category_id: s(b.category_id),
    business_line_id: s(b.business_line_id),
    service_description: s(b.service_description),
    recipient_name: s(b.recipient_name),
    recipient_address: s(b.recipient_address),
    customer_number: s(b.customer_number),
    payment_reference: s(b.payment_reference),
    payment_method: s(b.payment_method),
    tax_note: s(b.tax_note),
    vat_deductible_pct: n(b.vat_deductible_pct),
    vat_special_case: s(b.vat_special_case),
    income_tax_treatment: s(b.income_tax_treatment),
  };
}

const TEXT_KEYS = [
  "issuer",
  "issuer_address",
  "invoice_number",
  "order_number",
  "document_date",
  "due_date",
  "service_date",
  "service_period_from",
  "service_period_to",
  "currency",
  "company_code",
  "property_code",
  "category_id",
  "business_line_id",
  "service_description",
  "recipient_name",
  "recipient_address",
  "customer_number",
  "payment_reference",
  "payment_method",
  "tax_note",
  "vat_special_case",
  "income_tax_treatment",
] as const;
const SMALL_RECEIPT_LIMIT_EUR = 250;
const PAYMENT_AMOUNT_LIMITS: AmountLimits = { min: 0.01 };
const PAYMENT_AMOUNT_MAX = 10_000_000;

function parseFormNumber(field: string, text: string): number | null {
  return field === "vat_rate" || field === "vat_deductible_pct"
    ? parsePercentText(text)
    : parseDecimalInput(text);
}

const NUM_KEYS = [
  "amount_net",
  "vat_rate",
  "vat_amount",
  "amount_gross",
  "vat_deductible_pct",
] as const;

// The detail screen's six tabs, shared by the always-visible desktop row and the collapsed mobile
// disclosure so the two can never list a different set of tabs from each other.
const TAB_ITEMS = [
  { value: "uebersicht", labelKey: "documents.detail.tab.overview" },
  { value: "freigabe", labelKey: "documents.detail.tab.approval" },
  { value: "zahlung", labelKey: "documents.detail.tab.payment" },
  { value: "lieferant", labelKey: "documents.detail.tab.lieferant" },
  { value: "details", labelKey: "documents.detail.tab.details" },
  { value: "verlauf", labelKey: "documents.detail.tab.verlauf" },
] as const;

// English spotlight-target ids for each tab, keyed off the tab's own (German) value so a practice
// step can target one tab precisely without putting more German into a new identifier.
const TAB_TOUR_ID: Record<(typeof TAB_ITEMS)[number]["value"], string> = {
  uebersicht: "overview",
  freigabe: "approval",
  zahlung: "payment",
  lieferant: "supplier",
  details: "fields",
  verlauf: "history",
};

// Formular → DB-Änderungen (nur geänderte Felder); leere Strings → null.
// `invalid` lists numeric fields whose input couldn't be parsed — the caller must
// reject those instead of writing (a wrong number is worse than no change).
// `before` mirrors `changes` key for key with the value that was replaced. The history entry is
// written from it, and it is stored alongside the new values so the record stays readable even if
// the label wording here changes later.
/**
 * "Gemeinkosten" in the property picker.
 *
 * A sentinel in the form only. The invoice stores it as `is_overhead`, because a cost centre that
 * is not a building has no address, no VAT status and no company link, so a fake property row
 * would need every one of those columns to mean "ignore me". Saskia's rule (09.09.2026, 12:36):
 * "If it says overhead costs, then there is no property."
 */
const OVERHEAD = "__overhead";

// Onboarding practice step id -> the workflow stage it represents, for replaying
// document_status_changed against whichever of these three steps is the current one.
const WORKFLOW_STATUS_CHANGED_REPLAY: Record<
  string,
  { status: (typeof WORKFLOW_ORDER)[number]; actionId: string }
> = {
  "send-for-review": { status: "in_review", actionId: "send_for_review" },
  approve: { status: "approved_first", actionId: "approve" },
  "final-approve": { status: "approved_final", actionId: "final_approve" },
};

function diffChanges(
  form: FormState,
  b: Document,
): {
  changes: Partial<Document>;
  before: Record<string, unknown>;
  labels: string[];
  invalid: string[];
} {
  const changes: Record<string, unknown> = {};
  const before: Record<string, unknown> = {};
  const labels: string[] = [];
  const invalid: string[] = [];
  for (const k of TEXT_KEYS) {
    const next = form[k].trim() === "" ? null : form[k].trim();
    const alt = (b[k] as string | null) ?? null;
    if (next !== alt) {
      changes[k] = next;
      before[k] = alt;
      labels.push(k);
    }
  }
  for (const k of NUM_KEYS) {
    const next = parseFormNumber(k, form[k]); // null = cleared, NaN = invalid input
    if (next !== null && Number.isNaN(next)) {
      invalid.push(k);
      continue; // never overwrite a value with NaN — no silent data loss
    }
    const alt = (b[k] as number | null) ?? null;
    if (next !== alt) {
      changes[k] = next;
      before[k] = alt;
      labels.push(k);
    }
  }
  return { changes: changes as Partial<Document>, before, labels, invalid };
}

function DocumentDetail({ doc }: { doc: Document }) {
  // Same list state the page header's back link uses, so both return to the filtered list.
  const listSearch = useListSearch();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const supplierQ = useSupplier(doc.supplier_id ?? "");
  const invoiceAccountsQ = useInvoiceBankAccounts(doc.id, doc.supplier_id);
  const companiesQ = useCompanies();
  const assignsProperties = useFeature(PERMISSIONS.documentsPropertyAssignment);
  const lexofficeDocumentSyncOn = useFeature(PERMISSIONS.lexofficeDocumentSync);
  const paymentsOn = useFeature(PERMISSIONS.paymentsWrite);
  const filingSuccessQ = useFilingSuccess(doc.id);
  // A practice document reflects the tenant's real sync setting too; the sync call itself is guarded by doc.is_demo elsewhere.
  const paymentsHandledExternally = lexofficeDocumentSyncOn;
  const requireCompanyBeforeFinalApprove =
    useApprovalSettings().data?.requireCompanyBeforeFinalApprove ?? false;
  const propertiesQ = useProperties();
  const categoriesQ = useCostAnalysisCategories();
  const propertyCompaniesQ = usePropertyCompanies();
  const logQ = useProcessingLogForDocument(doc.id);
  const historyQ = useDocumentHistory(doc.id);
  const documentTypeFacetsQ = useDocumentsFacets();
  // Which rule currently wins for this receipt, per field. Shown even when the field is human-set
  // and therefore protected: knowing which rule you are overriding is the useful part.
  const rulesQ = useResolvedRules(doc.id);

  const updateDocument = useUpdateDocument(doc.id);
  const queryClient = useQueryClient();
  const emitOnboardingEvent = useEmitOnboardingEvent();
  const emitDocumentOpenedOnMount = useRef(() => {
    emitOnboardingEvent({ type: "document_opened", recordId: doc.id });
  });
  useEffect(() => emitDocumentOpenedOnMount.current(), []);
  // Replays the record's own current fields as a document_updated event, same as document_opened above.
  const emitDocumentStateOnMount = useRef(() => {
    emitOnboardingEvent({
      type: "document_updated",
      recordId: doc.id,
      data: documentUpdatedEventData(doc, {
        amount_net: doc.amount_net,
        vat_amount: doc.vat_amount,
        amount_gross: doc.amount_gross,
        company_code: doc.company_code,
        property_code: doc.property_code,
      }),
    });
  });
  useEffect(() => emitDocumentStateOnMount.current(), []);
  const { activeTaskId: activePracticeTaskId, currentStepId } = useOnboardingPractice();
  // Keyed off currentStepId so the bus's one remembered event matches whichever step is current, not a fixed burst.
  useEffect(() => {
    const stage = currentStepId ? WORKFLOW_STATUS_CHANGED_REPLAY[currentStepId] : undefined;
    if (!stage) return;
    const reachedRank = WORKFLOW_ORDER.indexOf(
      (doc.workflow_status ?? "received") as (typeof WORKFLOW_ORDER)[number],
    );
    if (reachedRank < WORKFLOW_ORDER.indexOf(stage.status)) return;
    emitOnboardingEvent({
      type: "document_status_changed",
      recordId: doc.id,
      data: { actionId: stage.actionId, nextStatus: stage.status },
    });
  }, [currentStepId, doc.id, doc.workflow_status, emitOnboardingEvent]);
  const { appUserId } = useAuth();
  const { demoCompanyCode, demoPropertyCode } = demoCompanyAndPropertyCodes(appUserId);
  const practiceGrossAmountNeedsFix =
    activePracticeTaskId === PRACTICE_INVOICE_TASK_ID &&
    practiceInvoiceAmountIsWrong(doc.amount_gross);
  const addNote = useAddNote(doc.id);
  const softDelete = useSoftDeleteDocument(doc.id);
  const applyRules = useApplyAssignmentRules();
  const setNotRelevant = useSetNotRelevant(doc.id);
  const clearNotRelevant = useClearNotRelevant(doc.id);
  const archive = useArchiveDocument(doc.id);
  const unarchive = useUnarchiveDocument(doc.id);
  const approvalRuleQ = useResolveApprovalRule(doc.id);
  const earlyPaymentDiscount = discountOpportunity(doc);

  // Per-section editing: only one section is editable at a time (its key here, or null).
  // Replaces the old single global edit button so a single field can be corrected in isolation.
  //
  // `darfAlsPerson` rather than useAuth().can: every permission-gated control on this screen has to
  // answer for the person in the "Handelnd als" picker, or the label lies. See
  // useActingCapabilities.
  const {
    actingAs,
    people: chainPeople,
    chooseActingAs,
    canActAls,
    isForeignIdentity,
    canAlsPerson,
  } = useActingCapabilities();
  const [editSection, setEditSection] = useState<string | null>(null);
  // Which of the six detail tabs is showing.
  const [activeTab, setActiveTab] = useTabParam(
    ["uebersicht", "freigabe", "zahlung", "lieferant", "details", "verlauf"] as const,
    "uebersicht",
  );
  const [form, setForm] = useState<FormState>(() => formFromDocument(doc));
  // The receipt as it looked when the open section started editing. The dirty check below diffs
  // against this rather than the live `beleg`, which keeps refetching underneath the open form.
  const [basis, setBasis] = useState<Document>(doc);
  const [note, setNote] = useState("");
  const [noteFormOpen, setNoteFormOpen] = useState(false);
  const [notRelevantReason, setNotRelevantReason] = useState("");
  const [archiveHint, setArchiveHint] = useState("");
  // Which destructive action is confirming. One slot, not three booleans: only one of these
  // dialogs can be open at a time, and the ⋮ menu that opens them closes on select.
  const [actionDialog, setActionDialog] = useState<
    "nichtRelevant" | "archivieren" | "verwerfen" | null
  >(null);
  const [pingOpen, setPingOpen] = useState(false);
  const pingRecipient = usePingRecipients();
  // Which direction the paid switch was flipped, held until it is confirmed. `null` = no dialog;
  // `true` = about to mark paid, `false` = about to withdraw the mark. Not a plain boolean open
  // flag, because the two directions say different things and one of them is not reversible by the
  // bank reconciliation.
  const [paidDialog, setPaidDialog] = useState<boolean | null>(null);
  // Selected supplier while editing the Lieferant tab (id, or "__none" to unlink).
  const [supplierChoice] = useState("__none");
  // Deductibility can be entered either as a percentage or as a fixed EUR amount (whichever is more
  // natural for the reviewer); this holds the amount side. vat_deductible_amount itself is a
  // GENERATED column and can never be written directly — only vat_deductible_pct (in `form`) is
  // ever sent to the DB, this is purely a convenience input kept in sync with it.
  const [deductionAmountInput, setDeductionAmountInput] = useState(() =>
    doc.vat_deductible_amount != null ? formatDecimalInput(doc.vat_deductible_amount, 2) : "",
  );
  // Pending reassignment awaiting confirmation (overwriting an already-set company/property).
  const [reassign, setReassign] = useState<{
    changes: Partial<Document>;
    before: Record<string, unknown>;
    labels: string[];
    // Every field this save touches, as before→after lines — what gets written to the history.
    changeLines: string[];
    isAssignment: boolean;
    // Only the assignment overwrites, which is what the dialog asks about.
    lines: string[];
  } | null>(null);

  const set = <K extends keyof FormState>(k: K, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const isEdit = (section: string) => editSection === section;
  // One section at a time: while a section is open, every other section's "Bearbeiten" button is
  // disabled (greyed out with a reason on hover, rather than gone, so the reviewer can still see
  // where editing lives). Without this, clicking another section's button ran startEdit and reset
  // the form from `beleg`, discarding everything typed into the open one -- the exact loss the
  // unsaved-changes dialog exists to prevent, reached without ever showing it.
  //
  // It also answers the permission question, because it is the ONE place every section's edit
  // affordance goes through. Without `invoices.book` the database refuses the write (the trigger in
  // migration 20260828270000), so an enabled button here could only ever open a form that fails on
  // save with a raw Postgres error -- the same defect the paid switch had.
  const canBook = canAlsPerson(PERMISSIONS.documentsWrite);
  const canCreateRule = canAlsPerson(PERMISSIONS.rulesWrite);
  const canEdit = (section: string) => canBook && (editSection === null || editSection === section);

  // The Lieferant section is edited through its own combobox instead of `form`, so diffChanges
  // cannot see it and it has to be checked separately (see speichernLieferant).
  const supplierChanged =
    editSection === "lieferant" &&
    (supplierChoice === "__none" ? null : supplierChoice) !== (basis.supplier_id ?? null);

  // Which fields the open edit form would throw away. `diffChanges` is the same helper the save
  // path uses, so "changed" here means exactly what "changed" means when saving -- no separate
  // notion of dirtiness that could disagree with it.
  //
  // Diffed against `basis`, the receipt as it was when this edit started, NOT against the live
  // `beleg`: that one refetches on window focus and after every mutation, so diffing against it
  // reported the server's own changes as the reviewer's unsaved input. Opening a section, typing
  // nothing and clicking "Regeln anwenden" was enough to produce a warning about fields nobody
  // had touched -- and saving from that state would have reverted the rules again.
  const changedFields = useMemo(() => {
    if (!editSection) return [];
    const { labels, invalid } = diffChanges(form, basis);
    // `invalid` is typed-but-unparseable input ("1.2.3" in Betrag brutto). It never reaches
    // `labels`, which made a mistyped number the one edit that could be dropped in silence --
    // while pressing Speichern would at least have said the value was unusable.
    // Named the way the person sees them on screen, not by column. diffChanges returns raw
    // FormState keys, and "invoice_number, amount_gross" is not what somebody who just typed
    // into "Rechnungsnummer" is looking for. Same map the history lines already use.
    return [...labels, ...invalid]
      .map((k) => FIELD_LABEL_DE[k] ?? k)
      .concat(supplierChanged ? [FIELD_LABEL_DE.supplier_id] : []);
  }, [editSection, form, basis, supplierChanged]);
  const hatUnsaved = changedFields.length > 0;

  const numberErrors = useMemo(() => {
    const found: Record<string, string> = {};
    if (!editSection) return found;
    const original = formFromDocument(basis);
    for (const field of NUM_KEYS) {
      if (form[field] === original[field]) continue;
      const problem = numberProblem(field, parseFormNumber(field, form[field]));
      if (problem) found[field] = t(`documents.detail.numberProblem.${problem}`);
    }
    return found;
  }, [editSection, form, basis, t]);

  const requiredErrors = useMemo(() => {
    const found: Record<string, string> = {};
    if (!editSection) return found;
    const original = formFromDocument(basis);
    const gross = parseDecimalInput(form.amount_gross);
    const isSmallReceipt =
      gross !== null && !Number.isNaN(gross) && Math.abs(gross) <= SMALL_RECEIPT_LIMIT_EUR;
    for (const field of ["issuer", "invoice_number"] as const) {
      if (field === "invoice_number" && isSmallReceipt) continue;
      if (form[field] !== original[field] && form[field].trim() === "") {
        found[field] = t("documents.detail.requiredProblem");
      }
    }
    return found;
  }, [editSection, form, basis, t]);

  const dateErrors = useMemo(() => {
    if (!editSection) return {};
    const problems = dateProblems(form, formFromDocument(basis));
    return Object.fromEntries(
      Object.entries(problems).map(([field, problem]) => [
        field,
        t(`documents.detail.dateProblem.${problem}`),
      ]),
    ) as Record<string, string>;
  }, [editSection, form, basis, t]);

  // Switching tabs closes the open section (that is deliberate), so with typed-but-unsaved input
  // it has to ask first. Without this, one click on another tab silently discarded up to 13 fields
  // somebody had just copied off a PDF, with nothing shown at all.
  const [tabRequest, setTabRequest] = useState<string | null>(null);

  // Leaving the invoice entirely: the back button, a link, a reload, closing the tab. The tab
  // strip is deliberately NOT blocked here -- it stays on the same invoice and is handled by
  // tabWunsch above, which can be more specific about what is going to happen.
  //
  // Navigations this screen triggers itself (the redirect after discarding the receipt) are not
  // somebody walking away from unsaved input: the record they were editing no longer exists, and
  // "Weiter bearbeiten" would cancel the redirect and leave them editing a deleted receipt. A ref
  // rather than state, so shouldBlockFn sees it in the same tick the navigation starts.
  const ownNavigation = useRef(false);

  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) =>
      !ownNavigation.current && hatUnsaved && current.pathname !== next.pathname,
    enableBeforeUnload: () => hatUnsaved,
    withResolver: true,
  });

  const discardQuestion = tabRequest !== null || blocker.status === "blocked";
  function changesDiscard() {
    if (tabRequest !== null) {
      setActiveTab(tabRequest);
      setEditSection(null);
      setTabRequest(null);
      return;
    }
    if (blocker.status === "blocked") {
      setEditSection(null);
      blocker.proceed();
    }
  }
  function nextEdit() {
    if (tabRequest !== null) {
      setTabRequest(null);
      return;
    }
    if (blocker.status === "blocked") blocker.reset();
  }

  /**
   * A scroll target parked until the tab holding it is actually on screen.
   *
   * Scrolling inside the click handler cannot work: the tab panel mounts after the state update,
   * so the node does not exist yet in that tick, and handleTabChange can defer the switch entirely
   * when there are unsaved edits. Parking the target and letting an effect resolve it handles both
   * -- including the case where the reader confirms the unsaved-changes prompt some seconds later.
   */
  /**
   * Whether the review box is open, and a brief flash after jumping to it.
   *
   * Closed on arrival, whatever the receipt's state. The header already says whether a review is
   * needed and how many reasons there are, so opening the panel for everyone pushed the document
   * and the tabs down the page to repeat a headline they had just read. It opens on request, from
   * the header chip.
   *
   * Controlled, because `<details open={...}>` is not: the attribute is written once, and after a
   * reader collapses the box by hand the DOM and the prop disagree, so re-rendering with the same
   * `open={true}` does nothing and the box stays shut for the rest of the visit.
   */
  // Open when the card is asking for something, collapsed when it only reports that every
  // check passed -- which is what the comment above always claimed and the initialiser never
  // did. Initial value only: once a reader toggles it, onToggle owns it for the visit.
  const [reviewOpen, setReviewOpen] = useState(() => checkReasonsDetail(doc).length > 0);
  const [reviewFlash, setReviewFlash] = useState(false);
  useEffect(() => {
    if (!reviewFlash) return;
    const id = window.setTimeout(() => setReviewFlash(false), 1800);
    return () => window.clearTimeout(id);
  }, [reviewFlash]);

  /** Open the review box, scroll it into view, and flash it so the eye lands on what changed. */
  const showReview = () => {
    setReviewOpen(true);
    setReviewFlash(true);
    // One frame later: <details> has to have been re-rendered open before scrolling to it, or the
    // browser scrolls to the collapsed summary and the reasons open below the fold.
    requestAnimationFrame(() => {
      document
        .getElementById(REVIEW_ANCHOR)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const [scrollTarget, setScrollTarget] = useState<{ tab: string; id: string } | null>(null);
  useEffect(() => {
    if (!scrollTarget || activeTab !== scrollTarget.tab) return;
    let frames = 0;
    let raf = 0;
    const attempt = () => {
      const el = document.getElementById(scrollTarget.id);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        // Scrolling alone drops the reader somewhere on a long tab with no sign of WHICH field the
        // card meant. Applied to the node rather than through state because every anchor is a
        // different section owned by different code.
        const flash = [
          "ring-2",
          "ring-amber-400",
          "ring-offset-4",
          "ring-offset-background",
          "rounded-lg",
        ];
        el.classList.add(...flash);
        window.setTimeout(() => el.classList.remove(...flash), 1800);
        setScrollTarget(null);
        return;
      }
      // The panel is not there yet, and nothing will re-run this effect to try again -- `activeTab`
      // and `scrollZiel` have both already settled. So keep looking across frames instead of
      // reading the DOM once and giving up, which is why this only ever worked when the tab was
      // ALREADY open: the tab value round-trips through the router (useTabParam navigates), so on a
      // switch `activeTab` flips a render or two before Radix mounts the matching TabsContent.
      // Bounded so a wrong id cannot spin forever.
      if (++frames < 60) raf = requestAnimationFrame(attempt);
      else setScrollTarget(null);
    };
    raf = requestAnimationFrame(attempt);
    return () => cancelAnimationFrame(raf);
  }, [scrollTarget, activeTab]);

  const jumpZu = (tab: string, id: string) => {
    setScrollTarget({ tab, id });
    handleTabChange(tab);
  };

  const handleTabChange = (v: string) => {
    if (hatUnsaved) {
      setTabRequest(v);
      return;
    }
    setActiveTab(v);
    setEditSection(null);
  };
  // Fires on the active tab itself, not inside handleTabChange, so a tab already open from the URL on load also counts.
  useEffect(() => {
    emitOnboardingEvent({
      type: "document_tab_opened",
      recordId: doc.id,
      data: { tab: activeTab },
    });
  }, [activeTab, doc.id, emitOnboardingEvent]);

  // Any section currently in edit disables the other sections' edit buttons (one at a time).
  // Start editing a section from the latest beleg, so edits never build on stale form state.
  function startEdit(section: string) {
    setForm(formFromDocument(doc));
    setBasis(doc);
    setDeductionAmountInput(
      doc.vat_deductible_amount != null ? formatDecimalInput(doc.vat_deductible_amount, 2) : "",
    );
    setEditSection(section);
  }

  // The vat_amount the deductibility math must follow is whatever is live in the form, not the
  // beleg prop from before this edit session started — the reviewer may have just corrected
  // vat_amount in the very same sitting, and the % <-> EUR conversion has to use that, not the
  // stale value on screen before they started editing.
  const liveVatAmountParsed = parseDecimalInput(form.vat_amount);
  const liveVatAmount =
    liveVatAmountParsed != null && !Number.isNaN(liveVatAmountParsed) ? liveVatAmountParsed : null;

  // Whichever of percentage/amount the user actually types drives the other; both ultimately
  // resolve to a single vat_deductible_pct, which is the only real column.
  function onDeductionPercentChange(v: string) {
    set("vat_deductible_pct", v);
    if (v.trim() === "") {
      setDeductionAmountInput("");
      return;
    }
    const pct = parsePercentText(v) ?? Number.NaN;
    if (Number.isFinite(pct) && liveVatAmount != null) {
      setDeductionAmountInput(
        formatDecimalInput(Math.round(((liveVatAmount * pct) / 100) * 100) / 100, 2),
      );
    }
  }
  function onDeductionAmountChange(v: string) {
    setDeductionAmountInput(v);
    if (v.trim() === "") {
      set("vat_deductible_pct", "");
      return;
    }
    const amount = parseDecimalText(v) ?? Number.NaN;
    if (Number.isFinite(amount) && liveVatAmount) {
      set(
        "vat_deductible_pct",
        formatDecimalInput(Math.round((amount / liveVatAmount) * 100 * 100) / 100, 2),
      );
    }
  }

  const deductionAmountProblem = amountProblem("money", deductionAmountInput);
  const deductionAmountError = deductionAmountProblem
    ? t(amountProblemMessageKey("money", deductionAmountProblem))
    : undefined;

  const supplier = supplierQ.data ?? null;
  // The accounts THIS document named. Only the ids matter here: the panel shows one account, and
  // this is what tells it that the account came off the invoice rather than off the supplier.
  const invoiceAccounts = useMemo(
    () =>
      invoiceAccountsQ.data?.origin === "invoice" ? (invoiceAccountsQ.data?.accounts ?? []) : [],
    [invoiceAccountsQ.data],
  );
  // What the payment opens on: the first account this document named that money can actually be
  // sent to. A masked IBAN is on file so somebody can complete it, not to be paid.
  const payableInvoiceAccount =
    invoiceAccounts.find((account) => account.is_payable !== false) ?? null;
  // Every account this supplier could be paid on, for the "andere wählen" dialog. A masked IBAN is
  // on file to be completed, never to be paid, so it is not offered.
  const suppliersAccountsQ = useSupplierBankAccounts(doc.supplier_id ?? undefined);
  const newSuppliersAccount = useAddSupplierBankAccount(doc.supplier_id ?? "");
  const accountLink = useLinkInvoiceBankAccount(doc.id);
  const payableAccounts = useMemo(
    () => (suppliersAccountsQ.data ?? []).filter((k) => k.is_active && k.is_payable !== false),
    [suppliersAccountsQ.data],
  );
  const [accountChoiceOpen, setAccountChoiceOpen] = useState(false);
  // What the pay dialog opens on: the account this document named, else the supplier's default.
  // Whoever is paying can still switch to any other account of theirs inside that dialog.
  const currentAccount =
    payableAccounts.find((k) => k.id === payableInvoiceAccount?.id) ??
    payableAccounts.find((k) => k.is_default) ??
    null;
  // Payable or not, every account either side knows about, for looking one up by id.
  const allAccounts = useMemo(
    () => [...(invoiceAccountsQ.data?.accounts ?? []), ...payableAccounts],
    [invoiceAccountsQ.data, payableAccounts],
  );
  const invoiceAccountIds = useMemo(
    () => new Set(invoiceAccounts.map((k) => k.id)),
    [invoiceAccounts],
  );
  // Three origins, in the order that answers "why is THIS the account": the document named it, it
  // is the supplier's standing account, or somebody chose it by hand.
  /**
   * Everything true of one account, as chips. They are independent on purpose: an account the
   * document named AND that the supplier already had shows both, which the single joined sentence
   * this replaces could not express without implying one followed from the other.
   */
  function accountChips(id: string): AccountChip[] {
    const account = allAccounts.find((k) => k.id === id);
    const fromDateInvoice = invoiceAccountIds.has(id);
    const chips: AccountChip[] = [];
    // "already saved" and "new" only mean anything ABOUT A DOCUMENT: they answer whether the
    // supplier was billing from this account before this invoice named it. Read off an account the
    // document never mentioned they are nonsense, and an account somebody typed a moment ago was
    // reporting itself as long since on file.
    // Printed on the document is the whole story of where this account came from. Adding "and the
    // supplier already had it" or "and a person typed it" beside that reads as three competing
    // accounts of the same fact, so being on the document silences both.
    if (fromDateInvoice) {
      chips.push({
        kind: "invoice",
        label: t("documents.detail.lieferant.zahlkonto.chip.rechnung"),
        hint: t("documents.detail.lieferant.zahlkonto.chip.rechnungHinweis"),
      });
      if (!account?.confirmed_at) {
        chips.push({
          kind: "new",
          label: t("documents.detail.lieferant.zahlkonto.neuBadge"),
          hint: t("documents.detail.lieferant.konten.neuHinweis"),
        });
      }
    }
    if (account?.is_default) {
      chips.push({
        kind: "default",
        label: t("documents.detail.lieferant.zahlkonto.chip.standard"),
        // When nothing was read off the document, the default is standing in, and that is the one
        // thing a reader most needs to know about why this account is on screen at all.
        hint: fromDateInvoice
          ? t("documents.detail.lieferant.zahlkonto.chip.standardHinweis")
          : t("documents.detail.lieferant.zahlkonto.standardHinweis"),
      });
    }
    // Nothing above applied, so there is one thing left to say: the supplier has it on file.
    if (chips.length === 0) {
      chips.push({
        kind: "manual",
        label: t("documents.detail.lieferant.zahlkonto.chip.manuell"),
        hint: t("documents.detail.lieferant.zahlkonto.chip.manuellHinweis"),
      });
    }
    return chips;
  }
  // Every account this document named, in the order it printed them, else the one account the
  // supplier is normally paid on. A masked IBAN is listed too: it was on the document, and hiding
  // it would be the panel claiming the invoice named nothing.
  const displayAccounts = invoiceAccountsQ.data?.accounts ?? [];
  // Nothing is recorded against this invoice, yet the supplier has an account: it was completed
  // after the invoice was read, so the two were never connected. Offered rather than assumed,
  // because attaching an account to an invoice is a statement about how it gets paid.
  const subsequentAccount =
    displayAccounts.length === 0
      ? (payableAccounts.find((k) => k.is_default) ?? payableAccounts[0] ?? null)
      : null;
  // The reader is deliberately NOT told "no account exists" when the document did print one and it
  // simply could not be read: those are different facts and only one of them is the supplier's.
  const ibanImDocument = String(doc.extracted?.iban ?? "").trim();
  const accountMissingExplanation = ibanImDocument
    ? t("documents.detail.lieferant.zahlkonto.leerLesefehler")
    : t("documents.detail.lieferant.zahlkonto.leerNichts");
  // The accounts this invoice can be paid to, worded once and rendered on two tabs. Lieferant
  // lists them as the supplier's bank details, Zahlung puts the pay control under the same list,
  // so an account reads identically wherever it is met.
  const paymentAccountsPanel = {
    accounts: displayAccounts.map((k) => ({
      id: k.id,
      iban: formatIBAN(k.iban),
      rawIban: k.iban,
      bankName: k.bank_name,
      bic: k.bic,
      chips: accountChips(k.id),
    })),
    emptyExplanation: accountMissingExplanation,
    labels: {
      account: t("documents.detail.lieferant.zahlkonto.konto"),
      info: t("documents.detail.lieferant.zahlkonto.chip.info"),
      emptyTitle: t("documents.detail.lieferant.zahlkonto.leerTitel"),
      add: t("documents.detail.lieferant.zahlkonto.hinzufuegen"),
      availableTitle: t("documents.detail.lieferant.zahlkonto.nachgetragenTitel"),
      link: t("documents.detail.lieferant.zahlkonto.verknuepfen"),
    },
    available: subsequentAccount
      ? {
          iban: formatIBAN(subsequentAccount.iban),
          bankName: subsequentAccount.bank_name,
        }
      : null,
    linking: accountLink.isPending,
    onLink: () =>
      subsequentAccount &&
      accountLink.mutate(subsequentAccount.id, {
        onSuccess: () =>
          toast.success(
            t("documents.detail.lieferant.zahlkonto.verknuepft", {
              iban: formatIBAN(subsequentAccount.iban),
            }),
          ),
        onError: (e) =>
          toast.error(t("documents.detail.toast.fehlgeschlagen", { error: errorText(e) })),
      }),
    onAdd: () => setAccountChoiceOpen(true),
  };
  // `?? []` on its own mints a fresh array every render, which makes every downstream useMemo that
  // depends on it recompute every render. Memoized once here so the master-data lists are stable
  // identities for the lookups below.
  const companies = useMemo(() => {
    const all = companiesQ.data ?? [];
    return activePracticeTaskId === PRACTICE_INVOICE_TASK_ID ? all.filter((g) => g.is_demo) : all;
  }, [companiesQ.data, activePracticeTaskId]);
  const company = useMemo(
    () => companies.find((g) => g.code === doc.company_code) ?? null,
    [companies, doc.company_code],
  );
  const properties = useMemo(() => {
    const all = propertiesQ.data ?? [];
    return activePracticeTaskId === PRACTICE_INVOICE_TASK_ID ? all.filter((o) => o.is_demo) : all;
  }, [propertiesQ.data, activePracticeTaskId]);
  const property = useMemo(
    () => properties.find((o) => o.code === doc.property_code) ?? null,
    [properties, doc.property_code],
  );
  // A property code that came from AI extraction but isn't in the master data — must be corrected.
  const propertyUnknown = !!doc.property_code && !property;

  const propertyCompanyLinks = useMemo(
    () =>
      (propertyCompaniesQ.data ?? []).map((link) => ({
        propertyId: link.property_id,
        companyId: link.company_id,
      })),
    [propertyCompaniesQ.data],
  );

  const companyCodesOfProperty = useMemo(() => {
    if (!property) return [];
    const companyIds = (propertyCompaniesQ.data ?? [])
      .filter((link) => link.property_id === property.id)
      .map((link) => link.company_id);
    return companies
      .filter((candidate) => companyIds.includes(candidate.id))
      .map((candidate) => candidate.code);
  }, [property, propertyCompaniesQ.data, companies]);

  const confirmationCardDocument = {
    companyCode: doc.company_code,
    propertyCode: doc.property_code,
    documentType: documentTypeKey(doc.document_type) ?? doc.document_type,
    isInvoice: doc.is_invoice ?? isIncomingInvoice(doc.document_type),
    companyConfirmedByHuman: doc.company_assignment_source === "human",
    propertyConfirmedByHuman: doc.property_assignment_source === "human",
    documentTypeConfirmedByHuman: doc.document_type_source === "human",
    isInvoiceConfirmedByHuman: doc.is_invoice_source === "human",
    extractedAddressCandidates: [
      typeof doc.extracted?.objekt_code === "string" ? (doc.extracted.objekt_code as string) : null,
      doc.service_description,
    ],
  };

  const needsConfirmation =
    doc.company_assignment_source !== "human" ||
    doc.property_assignment_source !== "human" ||
    doc.document_type_source !== "human" ||
    doc.is_invoice_source !== "human";

  const confirmationCardLabels: ConfirmationCardLabels = {
    title: t("documents.detail.confirmationCard.title"),
    titleConfirmed: t("documents.detail.confirmationCard.titleConfirmed"),
    titleChanged: t("documents.detail.confirmationCard.titleChanged"),
    companyLabel: t("documents.detail.field.gesellschaft"),
    companyPlaceholder: t("documents.detail.eingabe.gesellschaftWaehlen"),
    noCompanyOption: t("documents.detail.eingabe.keineWahl"),
    companySuggestion: (code) => t("documents.detail.field.gesellschaftVorschlag", { code }),
    companySuggestionAccept: t("documents.detail.field.gesellschaftUebernehmen"),
    propertyLabel: t("documents.detail.field.objekt"),
    propertyPlaceholder: t("documents.detail.eingabe.objektWaehlen"),
    noPropertyOption: t("documents.detail.eingabe.keineWahl"),
    addressRead: (text) => t("documents.detail.confirmationCard.addressRead", { text }),
    propertySuggestion: (code, name) => `${code} · ${name}`,
    propertyUnknown: t("documents.detail.confirmationCard.propertyUnknown"),
    documentTypeLabel: t("documents.detail.confirmationCard.documentTypeLabel"),
    documentTypePlaceholder: t("documents.detail.confirmationCard.documentTypePlaceholder"),
    noDocumentTypeOption: t("documents.detail.confirmationCard.noDocumentTypeOption"),
    isInvoiceLabel: t("documents.detail.confirmationCard.isInvoiceLabel"),
    isInvoiceYes: t("documents.detail.confirmationCard.isInvoiceYes"),
    isInvoiceNo: t("documents.detail.confirmationCard.isInvoiceNo"),
    discard: t("documents.detail.confirmationCard.discard"),
    confirm: t("documents.detail.confirmationCard.confirm"),
    saved: t("documents.detail.toast.gespeichert"),
    saveFailed: (reason) => t("documents.detail.toast.speichernFehlgeschlagen", { error: reason }),
  };

  async function handleConfirmationCardConfirm(input: ConfirmationCardConfirmInput) {
    const changes: Partial<Document> = {
      company_code: input.companyCode,
      company_id: companies.find((candidate) => candidate.code === input.companyCode)?.id ?? null,
      company_assignment_source: "human",
      property_code: input.propertyCode,
      property_id:
        properties.find((candidate) => candidate.code === input.propertyCode)?.id ?? null,
      property_assignment_source: "human",
      is_overhead: false,
      document_type: input.documentType,
      document_type_source: "human",
      is_invoice: input.isInvoice,
      is_invoice_source: "human",
    };
    await updateDocument.mutateAsync({
      changes,
      activityLog: {
        type: "booking",
        text: tDe("documents.detail.confirmationCard.historyNote"),
        data: {
          company_code: input.companyCode,
          property_code: input.propertyCode,
          document_type: input.documentType,
          is_invoice: input.isInvoice,
        },
      },
    });
    emitOnboardingEvent({
      type: "document_updated",
      recordId: doc.id,
      data: documentUpdatedEventData(doc, changes),
    });
    // A company assigned just now may already have an open bank transaction waiting for it: the
    // only other place matching runs is bank-sync, which looks at newly arrived transactions, not
    // at invoices that just gained a company. Best effort: a failed or slow match check here should
    // never block the confirmation that already saved.
    if (changes.company_id) {
      runTransactionMatching({ data: { direction: "incoming", companyId: changes.company_id } })
        .then(() => invalidateMatchState(queryClient))
        .catch(() => {});
    }
  }

  const validationFlatValue = useMemo(() => validationFlat(doc), [doc]);
  const checkDetail = useMemo(() => validationDetail(doc), [doc]);
  function gateValue(key: (typeof VALIDATION_GATES)[number]): boolean | null {
    const entry = checkDetail?.[GATE_DETAIL_FIELD[key]];
    if (entry) {
      if (entry.status === "not_applicable" || entry.status === "skipped") return null;
      return !detailFailed(entry);
    }
    const flat = validationFlatValue[key] ?? validationFlatValue[GATE_DETAIL_FIELD[key]];
    return typeof flat === "boolean" ? flat : null;
  }
  const frontChecklistGates: FrontChecklistGate[] = VALIDATION_GATES.map((key) => ({
    key,
    label: t(`documents.validierung.gate.${key}.label`),
    hint: t(`documents.validierung.gate.${key}.hint`),
    value: gateValue(key),
  }));

  const frontChecklistAccounts = (invoiceAccountsQ.data?.accounts ?? []).map((account) => ({
    iban: account.iban,
    origin: invoiceAccountsQ.data?.origin ?? ("invoice" as const),
  }));

  const frontChecklistDocument = {
    recipientName: doc.recipient_name,
    recipientAddress: doc.recipient_address,
    company: company ? { code: company.code, name: company.name, address: null } : null,
    propertyCode: doc.property_code,
    companyCodesOfProperty,
    accounts: frontChecklistAccounts,
    supplierKnownFlag: doc.validation?.iban_known_for_supplier ?? null,
    hasSupplier: !!doc.supplier_id,
  };

  const frontChecklistLabels: FrontChecklistLabels = {
    title: t("documents.validierung.result"),
    smallAmountBadge: t("documents.validierung.kleinbetrag"),
    smallAmountHint: t("documents.validierung.kleinbetragTitle"),
    automaticSectionTitle: t("documents.detail.checklist.automatic"),
    automaticSummary: (passed, total) =>
      t("documents.detail.checklist.automaticSummary", { passed, total }),
    manualSectionTitle: t("documents.detail.checklist.manual"),
    progress: (done, total) => t("documents.detail.checklist.progress", { done, total }),
    allCheckedBy: (actor, occurredAtFormatted) =>
      t("documents.detail.checklist.checkedBy", { actor, when: occurredAtFormatted }),
    markAllChecked: t("documents.detail.checklist.markAllChecked"),
    gateStatusText: (status: CheckStatus) =>
      t(
        `documents.validierung.state.${
          status === "ok" ? "erfuellt" : status === "fail" ? "nicht_erfuellt" : "nicht_anwendbar"
        }`,
      ),
    checkLabel: (key: ReceiptCheckKey) => t(`documents.detail.checklist.${key}.label`),
    checkReasonText: (key: ReceiptCheckKey, reason: string, params: Record<string, string>) =>
      t(`documents.detail.checklist.${key}.${reason}`, params),
    suretyText: (sureness: CheckSureness) => t(`documents.detail.checklist.surety.${sureness}`),
    tickFailed: (reason) => t("documents.detail.checklist.tickFailed", { error: reason }),
  };

  const lastAllCheckedEntry = (historyQ.data ?? []).find(
    (entry) => entry.type === ALL_CHECKED_HISTORY_TYPE,
  );
  const lastAllChecked = lastAllCheckedEntry
    ? {
        actor: lastAllCheckedEntry.actor,
        occurredAtFormatted: formatDateTime(lastAllCheckedEntry.created_at),
      }
    : null;

  const [checklistWriting, setChecklistWriting] = useState(false);
  const cardSaving = updateDocument.isPending && !checklistWriting;

  async function writeFrontChecklistHistoryEntry(entry: FrontChecklistHistoryEntry) {
    setChecklistWriting(true);
    try {
      await updateDocument.mutateAsync({ changes: {}, activityLog: entry });
    } finally {
      setChecklistWriting(false);
    }
  }

  // assignment_decided_by is ONE shared provenance column for both company and property (there is
  // no per-field source at the DB level — see the ZUORDNUNG_FELDER stamp below), so the SOURCE
  // ("Manual"/AI) is shown next to EACH of the two fields it actually covers, not only company:
  // editing just the property still stamps this column, and the reviewer needs to see "human"
  // land on the field they touched, not only on company. `hasValue` is NOT shared, though — each
  // field's own badge must gate on THAT field's own value, or an empty field reads as manually
  // assigned just because the other field has something in it (e.g. company set, property still
  // empty, showed "Manual" next to the empty property field too — QuelleBadge everywhere else in
  // this file gates hasValue per-field, e.g. `hasValue={beleg.vat_rate != null}`; this was the
  // odd one out).

  // BWA taxonomy (Screen 4/10; migration 0030) — the dropdown source for `category_id`. Every
  // non-deleted category stays selectable regardless of `is_active`, so a receipt already pointing
  // at a since-retired category still shows a real name instead of falling back to a raw id. Not
  // memoized: ~100 rows, cheap to map every render, and avoids chasing a closure through deps.
  const categories = useMemo(() => categoriesQ.data ?? [], [categoriesQ.data]);
  const categoriesById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  // "Coarse › Fine" for a tag under a parent, plain name for a coarse category picked on its own —
  // the briefing explicitly allows assigning at either granularity when the fine tag isn't known.
  const categoryLabel = (c: CostAnalysisCategory) =>
    c.parent_id ? `${categoriesById.get(c.parent_id)?.name ?? "?"} › ${c.name}` : c.name;
  // A category id in a history line is not a record of anything a person can check, so every
  // save path renders it through the taxonomy path instead.
  const categoryName = (id: unknown) => {
    const v = id as string | null | undefined;
    if (!v) return null;
    const c = categoriesById.get(v);
    return c ? categoryLabel(c) : v;
  };
  const categoryOptions = categories.map((c) => ({
    value: c.id,
    label: categoryLabel(c),
    keywords: c.code,
  }));
  const category = doc.category_id ? (categoriesById.get(doc.category_id) ?? null) : null;

  // The free-text `cost_category` is described in the code below as a legacy mirror that this
  // screen derives automatically -- true for anything edited HERE, but not for what the pipeline
  // wrote. Receipts carry the free text with no category_id at all, and the screen showed those as
  // "nicht kategorisiert" while the value sat in the row. It is the field the assignment-rule
  // engine targets, so calling it nothing was the one reading that was wrong.
  const freeTextCategory = !doc.category_id ? (doc.cost_category?.trim() ?? "") : "";
  // Only offered when the free text names a real category exactly (case aside). A near-miss is a
  // decision for a person, not something to guess at from a detail screen.
  const matchingCategory = useMemo(() => {
    if (!freeTextCategory) return null;
    const searched = freeTextCategory.toLowerCase();
    return (
      categories.find((c) => !c.is_catchall && c.name.trim().toLowerCase() === searched) ?? null
    );
  }, [freeTextCategory, categories]);

  // property → company (table property_companies, migration 0083). A property may genuinely belong
  // to more than one company (the client's dual-ownership cases — Hinterstraße is Infio AND this client),
  // so more than one match is a real state to surface, not a master-data contradiction to resolve.
  //
  // Offered as a suggestion rather than written silently: the reviewer stays the one who decides,
  // and a master-data gap (no company linked to this property) has to be visible instead of
  // resolving to "no company" behind their back.
  /**
   * The cost centre this invoice books to. Resolved from the FORM rather than the saved row, so the
   * number follows the property while it is being changed instead of lagging a save behind.
   *
   * The rule itself lives in `resolveKostenstelle` (src/lib/data/kostenstelle.ts), shared with the
   * invoice list and the property page so the three cannot disagree about what a receipt books to.
   */
  const costCentre = useMemo(
    () =>
      resolveCostCentre(
        {
          companyCode: form.company_code,
          propertyCode: form.property_code,
          overhead: form.property_code === OVERHEAD,
        },
        { companies, properties, links: propertyCompaniesQ.data ?? [] },
      ),
    [companies, properties, propertyCompaniesQ.data, form.company_code, form.property_code],
  );

  const issuerName = supplier?.name ?? doc.issuer ?? t("documents.detail.unknownSteller");
  // Every invoice used to sit in the browser tab as the same static "Beleg". Comparing two
  // receipts in two tabs is an ordinary thing to do here -- the supplier, the amount and the PDF
  // are all on screen to compare -- and the tab bar could not tell them apart. Supplier first
  // because that is the screen's own heading and what a tab truncates to; the number second
  // because two receipts from the SAME supplier is exactly the duplicate case people open two tabs
  // for.
  useEffect(() => {
    const nr = doc.invoice_number?.trim();
    document.title = pageTitle(`${issuerName}${nr ? ` · ${nr}` : ""}`);
  }, [issuerName, doc.invoice_number]);
  const confidence: Confidence = doc.extracted?.confidence ?? {};

  const lineItems = doc.line_items ?? [];
  const fullText = doc.ocr_fulltext ?? (doc.extracted?.fullText as string | undefined) ?? null;
  // Envelope metadata of the source email (Briefing Screen 2). One invoice can have several
  // processing_log rows (reprocessing, splits) but they share the same source email — prefer the
  // one matching this invoice's own source_item_id, else fall back to the most recent entry.
  const emailLog =
    (logQ.data ?? []).find((v) => v.source_item_id === doc.source_item_id) ??
    logQ.data?.[0] ??
    null;
  const wf = doc.workflow_status ?? "received";
  const directDebit = isDirectDebit(doc.payment_method);
  // Per-field first (extracted.validation_detail), falling back to the flat gates. `gruendeDetail`
  // stays what the badges count.
  const checks = useMemo(() => checkCard(doc), [doc]);
  const reasonsDetail = checks.reasons;

  const canApprove = canAlsPerson(PERMISSIONS.invoicesApprove);
  const canFinalApprove = canAlsPerson(PERMISSIONS.invoicesApproveFinal);
  const canAssign = canAlsPerson(PERMISSIONS.documentsWrite);

  const chainPeopleById = useMemo(() => new Map(chainPeople.map((p) => [p.id, p])), [chainPeople]);
  /**
   * Who either picker offers: active accounts, minus the owner account.
   *
   * The super admin is technical. It is never a chain step, an assignee or a deputy -- the
   * approval-rule pickers have excluded it from the start -- and the Acting as picker represents
   * it with its own first entry, so listing it again among the people was a duplicate of the
   * option directly above it.
   */
  const selectablePeople = useMemo(
    () => chainPeople.filter((p) => p.is_active && p.role_name !== "super_admin"),
    [chainPeople],
  );
  // NOT YOURSELF. Assigning is how you ask somebody ELSE to pick this up, and it notifies them
  // (migration 20260901160500) -- so handing it to yourself produces a message addressed to the
  // person who just sent it. The acting-as picker above keeps the unfiltered list on purpose: it
  // answers a different question, namely whose permissions the screen should behave with.
  const assignablePeople = useMemo(
    () => selectablePeople.filter((p) => p.id !== appUserId),
    [selectablePeople, appUserId],
  );
  // Name plus role, matching the approval-rule step pickers. "Petra Kistner" alone does not say
  // whether picking her produces a chain that can actually move.
  const peopleLabel = useCallback(
    (p: ChainPerson) => {
      const name = p.name ?? t("documents.detail.workflow.unbekannt");
      return p.role_name ? `${name} (${t(`team.role.${p.role_name}`)})` : name;
    },
    [t],
  );
  // useCallback so the memos below can depend on it honestly. An id that resolves to nobody is
  // NOT blank: a rule or an assignment pointing at a deleted account has to say so, or the field
  // reads as "not set" and the broken reference stays invisible.
  const peopleName = useCallback(
    (id: string | null | undefined) =>
      id ? (chainPeopleById.get(id)?.name ?? t("documents.detail.workflow.unbekannt")) : null,
    [chainPeopleById, t],
  );

  /**
   * Super-admin mode: every step on the ladder is clickable, each click running the manual status
   * correction behind the same confirmation dialog the "Status korrigieren" dropdown used to open.
   *
   * "Acting as (nobody)" is the switch. A super admin who picks it has stepped out of the approval
   * chain on purpose, so `nextLegalActions` has nothing to offer and the ladder would otherwise be
   * a row of dead circles -- which is exactly the moment a super admin wants to put an invoice
   * back where it belongs. Picking a person again leaves the mode and the normal gating returns.
   *
   * `darfHandelnAls` is load-bearing and must not be dropped for brevity. It used to be the
   * override PERMISSION, which every Admin holds, combined with `!actingAs` -- and actingAs was
   * also null for anybody simply missing from the approvers table, which handed a full status
   * bypass to every one of them. Only the owner account can reach this state now, and only by
   * choosing it.
   */
  // THE OWNER ACCOUNT, WHILE NOT STANDING IN FOR ANYBODY. This used to require `!actingAs`, i.e.
  // the "(niemand)" entry picked explicitly -- but with nothing picked yet `actingAs` is the owner
  // themselves, so the mode was unreachable: the picker already displayed that entry, so choosing
  // it fired no change. Impersonating a real approver still leaves the mode, which is the part
  // that matters: a correction taken while wearing somebody else's identity would be recorded
  // against them. Same shape Eiffler uses.
  const superAdminMode = canActAls && !isForeignIdentity;

  const legalActions = useMemo(
    () =>
      nextLegalActions(
        wf,
        approvalRuleQ.data ?? null,
        actingAs,
        doc.assigned_user_id,
        { canApprove, canFinalApprove },
        paymentsHandledExternally,
      ),
    [
      wf,
      approvalRuleQ.data,
      actingAs,
      doc.assigned_user_id,
      canApprove,
      canFinalApprove,
      paymentsHandledExternally,
    ],
  );

  // Rechnungsinfo opened with sixteen fields in four stacked grids, every one of them styled the
  // same. Six of them carry the decision; the rest are confirmation data you look at when something
  // already looks wrong. Off by default, and the toggle is remembered per person -- somebody whose
  // job IS the long tail should not re-open it on every invoice.

  /**
   * Where this invoice is along the chain, as five steps rather than four status pills.
   *
   * The pills stated four independent facts (confidence, review, workflow, payment) and left the
   * reader to assemble a position from them. A document has one position, so it is drawn as one
   * line. The two side paths -- `abgelehnt` and `nicht_relevant` -- are deliberately NOT on it:
   * they are exits from the chain, not points along it, and the strip says so instead of pretending
   * the document is somewhere it is not.
   */
  // The full ladder, taken from WORKFLOW_REIHENFOLGE rather than a second list kept in step by
  // hand. `rueckfrage` is dropped: it is a loop back to the review step, not a stage of its own,
  // which is why the canonical order has eight entries and the ladder has seven.
  // 'handed_over' is only reached by a pipeline stage switched off once bookkeeping is external, so skip it here too.
  const WORKFLOW_STEPS = useMemo(
    () =>
      WORKFLOW_ORDER.filter(
        (s) => s !== "query" && !(paymentsHandledExternally && s === "handed_over"),
      ),
    [paymentsHandledExternally],
  );
  // A document in `rueckfrage` is back at the review step, so that is where the marker sits; the
  // query itself is carried by the review chip and the Freigabe tab, not by a node on the line.
  const currentStep = WORKFLOW_STEPS.indexOf(
    (wf === "query" ? "in_review" : wf) as (typeof WORKFLOW_STEPS)[number],
  );
  const asideTheChain = wf === "rejected" || wf === "not_relevant";

  /**
   * The chain drawn above IS the control that moves the invoice along it.
   *
   * There used to be a "Workflow-Aktionen" menu next to the strip offering "Zur Prüfung geben" and
   * "Prüfen & freigeben" -- the same two transitions the strip was already drawing, named
   * differently and reached from somewhere else. One of the two had to go, and the menu is the one
   * that never said where the invoice would end up. So each ladder step that an available action
   * lands on becomes a button, and only the actions that move nowhere ON the ladder keep a button
   * of their own below it.
   */
  const stepsActions = useMemo(() => {
    const map = new Map<string, ApprovalAction>();
    for (const action of legalActions) {
      if (!CHAIN_ACTION_IDS.includes(action.id)) continue;
      const target = WORKFLOW_STEPS.indexOf(action.nextStatus as (typeof WORKFLOW_STEPS)[number]);
      // Off the ladder, backwards, or stamped by a DB trigger: not a circle.
      if (target < 0 || target <= currentStep) continue;
      if (AUTO_STEPS.includes(action.nextStatus)) continue;
      map.set(action.nextStatus, action);
    }
    return map;
  }, [legalActions, currentStep, WORKFLOW_STEPS]);

  /** The nearest step this person can move the invoice to; drives the dotted run and the arrow. */
  const nextActionStep = useMemo(() => {
    const match = WORKFLOW_STEPS.map((s, i) => (stepsActions.has(s) ? i : -1)).filter(
      (i) => i >= 0,
    );
    return match.length > 0 ? Math.min(...match) : null;
  }, [WORKFLOW_STEPS, stepsActions]);

  // Everything the strip cannot express. A query goes sideways, a rejection leaves the chain and a
  // failed payment goes backwards, so all three keep a button of their own under the bar. Three at
  // most, so they need no overflow menu behind them.
  const secondaryActions = useMemo(
    () => legalActions.filter((a) => stepsActions.get(a.nextStatus)?.id !== a.id),
    [legalActions, stepsActions],
  );

  /**
   * Why there is nothing to do, when there is nothing to do.
   *
   * "No step is available to you" is true but useless: the four reasons behind it need four
   * different responses -- ask an administrator, ask the named approver, nothing is wrong, or
   * wait. Naming the reason is the difference between a dead end and an instruction.
   */
  const noActionsReason = useMemo(() => {
    if (legalActions.length > 0) return null;
    if ((APPROVAL_TERMINAL_STATUSES as string[]).includes(wf)) return { key: "closed" };
    // Only the super admin can reach this, and only by choosing "(nobody)" in the Acting as
    // picker. It used to fire for anybody simply missing from the approvers table, which is a
    // state that cannot exist now that the chain names accounts.
    // Only the super admin can deliberately stand outside the chain, and superAdminModus renders
    // its own message for that. For anybody else this is the directory still loading -- which used
    // to print "you are not set up as an approver": alarming, and for that fraction of a second
    // false. An unresolved identity is not a fact worth stating.
    if (!actingAs) return canActAls ? { key: "keinFreigeber" } : null;
    // The permission, before the rule. nextLegalActions returns an empty list for a missing
    // `invoices.approve` before it looks at the chain at all, so without this the reader was told
    // "no step is available" -- true, and silent about the one thing that would fix it. Worded
    // differently when previewing somebody else, because "you lack the right" is then false.
    if (!canApprove)
      return {
        key: isForeignIdentity ? "keinRechtPerson" : "keinRecht",
        names: actingAs.name ?? "",
      };
    const rule = approvalRuleQ.data;
    if (rule) {
      const names = [rule.step_1_user_id, rule.step_2_user_id]
        .map((id) => peopleName(id))
        .filter(Boolean)
        .join(", ");
      // A rule that matches but names nobody. Reading the names out would produce "assigned to .
      // Only they can approve it" -- a sentence with a hole in it, blaming a person who does not
      // exist. It is a broken rule, and saying so is the only thing that leads anywhere.
      if (!names) return { key: "regelOhneFreigeber" };
      // An assignment counts as being in the chain, exactly as nextLegalActions treats it. Without
      // this, somebody an admin assigned the invoice to would be told "only {{namen}} can approve
      // it" -- which the assignment has just made untrue.
      const inside =
        rule.step_1_user_id === actingAs.id ||
        rule.step_2_user_id === actingAs.id ||
        doc.assigned_user_id === actingAs.id;
      // Named in the rule but not at this step: it is somebody else's move, not a permission problem.
      if (inside) return { key: "andererSchritt", names };
      return { key: "nichtImRegelwerk", names };
    }
    return { key: "keineSchritte" };
  }, [
    legalActions.length,
    wf,
    actingAs,
    canActAls,
    canApprove,
    isForeignIdentity,
    approvalRuleQ.data,
    doc.assigned_user_id,
    peopleName,
  ]);

  /**
   * Why a step further along the chain cannot be clicked.
   *
   * A greyed-out circle with a not-allowed cursor and nothing else says "no" without saying why,
   * which is the same dead end `keineAktionenGrund` exists to avoid one level up. Four reasons,
   * four different responses: wait for the system, wait for the invoice to get there, it will be
   * skipped, or it is not your move.
   */
  function stepsBlockReason(index: number, step: string): string | null {
    // Already reached, or where the invoice is right now. Nothing to explain.
    if (currentStep >= 0 && index <= currentStep) return null;
    // 'bezahlt' and after. None of the three is clickable, but they are not blocked for the same
    // reason and a single sentence covering all three said nothing about any of them: 'bezahlt'
    // comes off a confirmed payment (trigger, migration 0049), 'handed_over' off the DATEV
    // handover (trigger, migration 0051), and 'closed' off NOTHING -- no trigger and no
    // approval action writes it, so the only route to it is the manual "Status korrigieren"
    // select in the Freigabe tab. Each step names its own mechanism.
    if (AUTO_STEPS.includes(step as WorkflowStatus))
      return t(`documents.detail.stufenNav.gesperrt.stufe.${step}`, {
        defaultValue: t("documents.detail.stufenNav.gesperrt.automatisch"),
      });
    // Step-specific answers first. The generic "nothing is available" below is the
    // catch-all, and it fires whenever legalActions is empty -- which is the normal
    // state at 'bezahlt' and beyond, so it was swallowing the precise reason these two
    // steps have.
    // One sentence for the closing step, whoever is reading and wherever the invoice is. It is
    // blocked for two reasons at once (not at DATEV yet, and only a supervisor closes it), and
    // answering only one of them left the reader to discover the other by trying.
    if (step === "closed") return t("documents.detail.stufenNav.gesperrt.abschluss");
    if (step === "approved_final") {
      const rule = approvalRuleQ.data;
      // Mirrors nextLegalActions' own test, so the reason a step is locked can never contradict
      // whether it is actually clickable.
      const canFinal = rule
        ? !!rule.step_2_user_id && rule.step_2_user_id === actingAs?.id
        : canFinalApprove;
      if (!canFinal)
        return rule?.step_2_user_id
          ? t("documents.detail.stufenNav.gesperrt.nurFreigeber", {
              name: peopleName(rule.step_2_user_id) ?? "",
            })
          : t("documents.detail.stufenNav.gesperrt.nurVorgesetzter");
    }

    // Nothing is available at all: the header already has a sentence for that case, and it names
    // the actual cause (not an approver, rule without approvers, somebody else's step).
    if (legalActions.length === 0)
      return noActionsReason
        ? t(`documents.detail.keineAktionen.${noActionsReason.key}`, {
            names: noActionsReason.names ?? "",
          })
        : t("documents.detail.keineAktionen.keineSchritte");
    // A step this person will NEVER be able to take, whatever the invoice does next. Only the
    // manager role may run `final_approve` (or, when a rule applies, its step-2 approver), so an
    // assistant reading "once the assistant has approved it" was being promised a circle that
    // would still be dead after their own approval. Who may act has to beat what has to happen
    // first, or the sentence describes a future that never arrives for this reader.
    // Between here and the step you may take: a manager's approval out of review lands on
    // 'approved_final' and passes straight over 'approved_first'.
    if (nextActionStep != null && index < nextActionStep)
      return t("documents.detail.stufenNav.gesperrt.uebersprungen", {
        step: t(`documents.workflow.${WORKFLOW_STEPS[nextActionStep]}`),
      });
    // Further along the chain. What is missing is an EVENT, so the sentence names the event rather
    // than a position: "Freigegeben (Vorgesetzter)" is waiting for the assistant to approve, which
    // reads better than "once the invoice has reached „Freigegeben (Assistenz)“" and better still
    // than pointing at whichever step happens to be clickable right now. The generic version,
    // built from the preceding step's label, stays as the fallback for a step with no sentence of
    // its own.
    if (index > 0)
      return t(`documents.detail.stufenNav.gesperrt.voraussetzung.${step}`, {
        defaultValue: t("documents.detail.stufenNav.gesperrt.spaeter", {
          step: t(`documents.workflow.${WORKFLOW_STEPS[index - 1]}`),
        }),
      });
    return t("documents.detail.stufenNav.gesperrt.nichtErlaubt");
  }

  /** The company's own name; the code stays as the tooltip. */
  const companyName = useMemo(() => {
    if (!doc.company_code) return null;
    return companiesQ.data?.find((g) => g.code === doc.company_code)?.name ?? doc.company_code;
  }, [companiesQ.data, doc.company_code]);

  /** How long this invoice has been at its current step, as a phrase rather than a timestamp. */
  const stepSince = useMemo(() => {
    const latest = (historyQ.data ?? [])[0]?.created_at ?? doc.created_at;
    if (!latest) return null;
    const days = Math.floor((Date.now() - new Date(latest).getTime()) / (24 * 60 * 60 * 1000));
    if (days <= 0) return t("documents.detail.seit.heute");
    if (days === 1) return t("documents.detail.seit.gestern");
    return t("documents.detail.seit.vorTagen", { days });
  }, [historyQ.data, doc.created_at, t]);

  /**
   * The reported checks, as readable sentences.
   *
   * `gruendeDetail` holds check FIELDS ("summe_ok") and reason ids, not text. The review box was
   * translating them locally, so anything else showing the same reasons -- the header tooltip --
   * would have printed the raw keys. Derived once, used by both.
   *
   * Nothing else goes in here. The card used to append a confidence-band sentence, a traffic-light
   * sentence, the pipeline's free-text `decision_reason` and a "nobody has confirmed this yet"
   * fallback whenever the check list came out empty. All four described the receipt rather than a
   * check, and the last one rendered as "1 check" above its own text "no automatic check failed".
   * The card reports validation and only validation; every other axis has its own place on screen.
   */
  const checkReasonsText = useMemo(
    () => checkReasonsDisplay(reasonsDetail, t, FIELD_JUMPTARGET),
    [reasonsDetail, t],
  );

  /**
   * The service period as one line: a range where the invoice gives two dates, a single date
   * where it gives one. Null when there is nothing to add -- no dates at all, or a service date
   * identical to the invoice date, which is the common case and says nothing the row above does
   * not already say.
   */
  const servicePeriod = useMemo(() => {
    const fromDate = doc.service_period_from;
    const toDate = doc.service_period_to;
    if (fromDate && toDate && fromDate !== toDate)
      return `${formatDate(fromDate)} – ${formatDate(toDate)}`;
    const single = doc.service_date ?? fromDate ?? toDate;
    if (!single || single === doc.document_date) return null;
    return formatDate(single);
  }, [doc.service_period_from, doc.service_period_to, doc.service_date, doc.document_date]);

  /** Days past due; null when there is no due date or it has not passed. */
  const daysOverdue = useMemo(() => {
    if (!doc.due_date || doc.paid_at) return null;
    const days = Math.floor(
      (Date.now() - new Date(doc.due_date).getTime()) / (24 * 60 * 60 * 1000),
    );
    return days > 0 ? days : null;
  }, [doc.due_date, doc.paid_at]);

  /** Overdue chip text: plain days under a year, years and months beyond that. */
  const overdueText = useMemo(() => {
    if (daysOverdue == null) return null;
    if (daysOverdue < 365) {
      return t("documents.detail.faellig.ueberfaelligKurz", { days: daysOverdue });
    }
    const monthsTotal = Math.floor(daysOverdue / 30.44);
    const years = Math.floor(monthsTotal / 12);
    const months = monthsTotal % 12;
    if (months === 0) return t("documents.detail.faellig.ueberfaelligJahre", { years });
    return t("documents.detail.faellig.ueberfaelligJahreMonate", { years, months });
  }, [daysOverdue, t]);

  /**
   * The one thing this invoice needs next, stated as a verb.
   *
   * Read top to bottom and the first match wins, in the order a person would triage: something is
   * wrong with the extraction -> a decision is owed -> it is waiting on somebody else -> it is
   * done. Nothing here is new state; it is the same `wf`, `gruende` and `legalActions` the axes
   * and the Freigabe tab already read, said as an instruction instead of a status.
   */
  // The "next step" banner that used to be derived here is gone. Its one remaining branch printed
  // `gruende.slice(0, 2).join(" · ")`, and `gruende` holds reason IDS, not sentences, so it put
  // raw keys like "ust_satz_ungueltig" on the screen. Everything it could have said is said
  // better elsewhere: the review box lists the failed checks in words, and the header's ladder
  // carries the workflow step. Every other branch already returned null.

  // Escalation badge (Briefing Screen 6: "deputy for absences ... escalation after X days").
  // Stored + displayed only, never auto-reassigns — computed live from the last verlauf
  // timestamp against whichever approver is currently responsible, no cron job.
  //
  // Only states with a genuine single "still needs to act" person get a responsible approver:
  // step 1 owns eingegangen/in_pruefung/rueckfrage, step 2 owns freigegeben_assistenz AND
  // freigegeben_vorgesetzter (the approving manager stays responsible for getting it paid, even
  // after delegating execution to the account holder — see paymentHandoff below, since
  // 'approved_final' IS the "awaiting payment" state, migration 0036). Beyond that,
  // 'bezahlt' has no single "still needs to act" person outside a payment failure, so there is
  // deliberately no fallback to step 1, who already did their part.
  const responsibleApproverId =
    wf === "approved_first" || wf === "approved_final"
      ? approvalRuleQ.data?.step_2_user_id
      : wf === "received" || wf === "in_review" || wf === "query" || !wf
        ? approvalRuleQ.data?.step_1_user_id
        : undefined;
  // The directory includes DEACTIVATED people on purpose: deactivating somebody never edits the
  // approval_rules that already name them, so a rule can keep pointing at them indefinitely.
  // Resolving only against active accounts would make that indistinguishable from "nobody is
  // responsible" -- this way the UI below can tell the two apart and warn instead of showing
  // nothing at all.
  const responsibleApprover = responsibleApproverId
    ? (chainPeopleById.get(responsibleApproverId) ?? null)
    : null;
  // There is no trashed state any more. An approver row could be soft-deleted independently of
  // is_active, which needed its own warning and its own fix (restore from the Papierkorb vs. flip
  // the switch); an account has one switch, so one warning covers it.
  const responsibleApproverInactive = !!responsibleApprover && !responsibleApprover.is_active;

  // 'assigned' also shows here, on top of the general Verlauf tab — the "Zugewiesen an" field
  // it logs lives on this same Freigabe tab, so its history belongs next to it too.
  const approvalActionHistory = useMemo(
    () =>
      // 'query' included. It used to be excluded here and shown in a Queries card of its
      // own, which left the approval history with a hole exactly where the chain had turned
      // around: the invoice went back for a query and this list did not mention it. The query's
      // comment rides along on the row, so nothing is lost by dropping the second card.
      (historyQ.data ?? []).filter(
        (v) => APPROVAL_HISTORY_TYPES.includes(v.type) || v.type === "assigned",
      ),
    [historyQ.data],
  );
  const generalHistory = useMemo(
    () => (historyQ.data ?? []).filter((v) => !APPROVAL_HISTORY_TYPES.includes(v.type)),
    [historyQ.data],
  );
  const allNotes = useMemo(
    () => (historyQ.data ?? []).filter((v) => v.type === "note"),
    [historyQ.data],
  );
  const headerNotes = allNotes.slice(0, HEADER_NOTE_COUNT);

  // The escalation clock must move only on genuine approval-chain activity, not on an unrelated
  // note/supplier change/archive toggle — otherwise those silently clear an overdue badge without
  // the approval itself having moved. Reuses the same approval-specific list as the workflow
  // history below, rather than the newest entry of any type.
  const lastMovedAt =
    approvalActionHistory.reduce<string | null>(
      (latest, v) => (!latest || v.created_at > latest ? v.created_at : latest),
      null,
    ) ?? doc.created_at;
  const daysSinceLastMove = (Date.now() - new Date(lastMovedAt).getTime()) / 86_400_000;
  // An inactive or trashed approver's own escalation clock is moot -- they can't act on it either
  // way, so the warning below takes over instead of the normal overdue banner.
  const isOverdue =
    !responsibleApproverInactive &&
    !!responsibleApprover?.escalation_days &&
    daysSinceLastMove > responsibleApprover.escalation_days;

  /**
   * The workflow history as ONE chronological list: each entry is a move, and each move carries
   * where it went, how long the previous state had lasted, and who made it.
   *
   * This replaces two cards that described the same events from different angles -- an "approval
   * history" listing who did what, and a "time per step" listing how long each leg took -- with no
   * way to line a row in one up against a row in the other. Every fact either card carried belongs
   * to the same event, so it is one row.
   *
   * Oldest first, top to bottom, because each row's left-hand state is the previous row's
   * right-hand state: read downwards, the column spells out the path the invoice actually took.
   */
  const workflowHistory = useMemo(() => {
    const chronological = [...approvalActionHistory].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
    // The invoice arriving is the implicit first state -- no history row is written for it, but
    // every duration on the first move is measured from it.
    let fromDateLabel = t("documents.detail.historie.eingegangen");
    let fromDateAt = doc.created_at;
    return chronological.map((v) => {
      const nach = historyBasis(v, t);
      const row = {
        v,
        fromDate: fromDateLabel,
        nach,
        extra: historyExtra(v, t),
        ms: new Date(v.created_at).getTime() - new Date(fromDateAt).getTime(),
      };
      fromDateLabel = nach;
      fromDateAt = v.created_at;
      return row;
    });
  }, [approvalActionHistory, doc.created_at, t]);

  // AI confidence, review, workflow and payment are SEPARATE signals — surfaced and explained
  // independently in the header (the user must be able to read "how sure the AI is" apart from
  // "does a human need to check it"). Bank matches drive the reconciliation axis; the same query
  // powers the Payment & reconciliation card below (React Query dedupes it).
  const headerMatchesQ = useDocumentMatches(doc.id);
  // Sums the amount allocated to THIS invoice per link, not the whole transaction: one collective
  // transfer of 3.000 paying three invoices of 1.000 must count 1.000 here, not 3.000.
  const headerMatchedSum = (headerMatchesQ.data ?? [])
    .filter((m) => m.status === "confirmed")
    .reduce((s, m) => s + Math.abs(m.amount_matched ?? 0), 0);
  // A suggestion nobody has confirmed or rejected yet. It contributes nothing to headerMatchedSum
  // (that counts confirmed links only), so without this the header said "Nicht abgeglichen" while a
  // transaction sat one tab away waiting for a yes or a no.
  const headerHatSuggestion = (headerMatchesQ.data ?? []).some((m) => isOpenSuggestion(m.status));
  const overviewShowsMatch = (headerMatchesQ.data ?? []).some(
    (m) => isOpenSuggestion(m.status) || m.status === "confirmed",
  );
  const matching = matchingStatus(
    doc.amount_gross,
    headerMatchedSum,
    headerHatSuggestion,
    Boolean(doc.paid_at),
  );
  const paymentReasonIds = paymentReasons(doc, matching, !paymentsHandledExternally);

  function save() {
    if (
      Object.keys(numberErrors).length > 0 ||
      Object.keys(dateErrors).length > 0 ||
      Object.keys(requiredErrors).length > 0
    ) {
      return;
    }
    // Against `basis` (the receipt when this edit opened), so the write covers exactly the fields
    // the reviewer touched. Diffing against the live `beleg` meant that anything the server had
    // changed underneath the open form -- a rule run, another reviewer -- came out as a change of
    // theirs and was written back from the stale form value, silently undoing it.
    const { changes, labels, invalid } = diffChanges(form, basis);
    // The history records what was actually overwritten, which is the value live NOW, not the one
    // on screen when the section was opened.
    const before: Record<string, unknown> = Object.fromEntries(
      labels.map((k) => [k, (doc[k as keyof Document] as unknown) ?? null]),
    );
    if (invalid.length > 0) {
      toast.error(t("documents.detail.toast.ungueltigeZahl", { fields: invalid.join(", ") }));
      return;
    }
    // Captured BEFORE any synthetic additions below, so a business-line-driven deductibility
    // recompute (added further down) is never mistaken for the reviewer editing deductibility
    // themselves.
    const deductibilityEditedByHand =
      "vat_deductible_pct" in changes || "vat_special_case" in changes;
    // Keep the foreign keys in sync with the edited codes, so relational queries and the
    // free-text codes can't disagree (company already did this; property now does too).
    if ("company_code" in changes) {
      const g = companies.find((x) => x.code === changes.company_code);
      (changes as Record<string, unknown>).company_id = g?.id ?? null;
    }
    if ("property_code" in changes) {
      // Gemeinkosten is not a property. It goes to its own column and clears the property, which
      // the database also insists on (invoices_overhead_xor_property).
      const overhead = changes.property_code === OVERHEAD;
      (changes as Record<string, unknown>).is_overhead = overhead;
      if (overhead) (changes as Record<string, unknown>).property_code = null;
      const o = overhead ? undefined : properties.find((x) => x.code === changes.property_code);
      (changes as Record<string, unknown>).property_id = o?.id ?? null;

      // The VAT treatment hangs on the property's own vat_status (migration 0083; previously
      // derived from the business line). So a reviewer changing the property has to carry
      // vat_treatment with it.
      //
      // Without this the value stays derived from the PREVIOUS property, and the pipeline can no
      // longer correct it either: a human assignment freezes vat_treatment against re-extraction.
      // That leaves a receipt claiming, say, "taxable" under a property that is tax-exempt,
      // which is a wrong number with tax consequences rather than a cosmetic mismatch.
      (changes as Record<string, unknown>).vat_treatment = o?.vat_status ?? null;

      // Deductibility is driven by the property's vat_status the same way (migration 0031, re-keyed
      // 0083). The DB trigger that keeps it in sync only ever touches an ai/null-sourced value, so
      // it silently leaves a rule- or human-sourced deductibility stale when the property changes —
      // a stale % under the WRONG property is a wrong tax number, not a cosmetic mismatch, exactly
      // like vat_treatment above. Skipped only when the reviewer is editing deductibility by hand in
      // this very same save — their explicit value wins, not the property's default.
      if (!deductibilityEditedByHand) {
        const pct = o?.vat_status === "taxable" ? 100 : o?.vat_status === "exempt" ? 0 : null;
        (changes as Record<string, unknown>).vat_deductible_pct = pct;
        (changes as Record<string, unknown>).vat_deductibility_source = pct == null ? null : "ai";
      }
    }
    if ("category_id" in changes) {
      // ONE category, picked from the real BWA taxonomy — cost_category is no longer edited
      // directly, it's derived automatically from the chosen category's own name, exactly like
      // the rule engine already derives it, so the two columns can never disagree again.
      const chosen = changes.category_id ? categoriesById.get(changes.category_id as string) : null;
      (changes as Record<string, unknown>).cost_category = chosen?.name ?? null;
    }

    // Provenance. Anything edited here was edited by a person, so the touched fields are stamped
    // 'human' and become untouchable for the rule engine (apply_assignment_rules skips them).
    // Stamped per dimension rather than once for the whole form: correcting the category must not
    // silently freeze the VAT rate against a rule that would still improve it.
    const ASSIGNMENT_FIELDS = ["company_code", "property_code"];
    // Per FIELD, not per dimension: the two used to share one assignment_decided_by column, so
    // correcting only the company also marked the property human-decided and its badge flipped to
    // "manual" on a field nobody had touched.
    //
    // Never assignment_source: that column belongs to the pipeline and records HOW the company was
    // resolved, so writing 'human' into it would erase that.
    if ("company_code" in changes) {
      (changes as Record<string, unknown>).company_assignment_source = "human";
    }
    if ("property_code" in changes) {
      (changes as Record<string, unknown>).property_assignment_source = "human";
    }
    if ("business_line_id" in changes) {
      (changes as Record<string, unknown>).business_line_assignment_source = "human";
    }
    if ("cost_category" in changes || "category_id" in changes) {
      // Shared provenance: category_id and cost_category describe the same categorization
      // decision, one structured and one free text (types.ts), so either one being human-edited
      // marks both as human-decided.
      (changes as Record<string, unknown>).cost_category_source = "human";
    }
    if ("vat_rate" in changes || "vat_amount" in changes) {
      (changes as Record<string, unknown>).vat_source = "human";
    }
    if (deductibilityEditedByHand) {
      (changes as Record<string, unknown>).vat_deductibility_source = "human";
    }

    if (labels.length === 0) {
      toast.info(t("documents.detail.toast.keineAenderungen"));
      setEditSection(null);
      return;
    }

    // Explicit before→after history for EVERY changed field, not only the assignment ones. Persisted
    // German (do NOT translate) — mirrors workflowLabelDe usage. A field name on its own ("Felder
    // geändert: amount_gross") is useless to whoever reads the history later: the value that was
    // corrected away is precisely the one they came looking for.
    //
    // A code is replaced by the name it stands for where one exists. "Lieferant: 4f2c-…" is not a
    // record of anything a person can check.
    const DISPLAY: Record<string, (value: unknown) => string | null> = {
      category_id: categoryName,
    };

    const changeLines = labels.map((k) =>
      fieldChangeDe(k, doc[k as keyof Document], changes[k as keyof Document], DISPLAY[k]),
    );

    // `reassignLines` are overwrites of an assignment that was ALREADY set; those need an explicit
    // confirmation before we commit. Clearing one (unlink) does not: removing an assignment is the
    // briefing's own escape hatch and must not be gated behind a dialog.
    const reassignLines = labels
      .filter((k) => ASSIGNMENT_FIELDS.includes(k) && !!doc[k as keyof Document])
      .map((k) =>
        fieldChangeDe(k, doc[k as keyof Document], changes[k as keyof Document], DISPLAY[k]),
      );

    // Assignment changes log as typ "booking", pure field edits as "change". Either way the
    // text carries the full list of before→after lines.
    const isAssignment = labels.some((k) => ASSIGNMENT_FIELDS.includes(k));

    if (reassignLines.length > 0) {
      // Overwriting an existing assignment — make it explicit before committing.
      setReassign({
        changes,
        before,
        labels,
        changeLines,
        isAssignment,
        lines: reassignLines,
      });
      return;
    }
    commitSave(changes, before, labels, changeLines, isAssignment);
  }

  // Promotes the free-text category to the structured one. Goes through the same save path as any
  // other edit, so it lands in the receipt's history like a hand-made change rather than appearing
  // out of nowhere. cost_category is left exactly as it was: this links the value, it does not
  // rewrite it.
  /**
   * Whether each assignment still needs a person, as opposed to merely being empty.
   *
   * Empty and undecided are not the same thing. A reviewer who looks at an invoice and concludes
   * that no property applies has DEALT with it, and the card should stop asking -- but the column
   * is still null, so "is it filled?" would nag for ever. `assignment_decided_by` and
   * `cost_category_source` already record that a human decided the dimension (they are what stops
   * apply_assignment_rules overwriting a hand-made choice), so the card keys on those instead.
   *
   * Choosing "none" therefore writes only the stamp -- except for the company, where NZO
   * ("Nicht zugeordnet") is a real row that means exactly this and is what every filter and KPI
   * tile already treats as unassigned.
   */
  const NO_CHOICE = "__keine";
  // `assignment_decided_by` is ONE column for two dimensions -- the existing save path stamps it
  // whenever company_code OR property_code changes -- so it cannot say which of the two a person
  // settled. Keying both on it meant choosing "none" for the company also marked the property
  // decided, and the property row vanished from the card unanswered.
  //
  // The company does not need the stamp: NZO ("Nicht zugeordnet") is a real row meaning exactly
  // "decided, none", so a non-null company_code IS the evidence. The stamp is left to the property,
  // which has no such code and where empty would otherwise be indistinguishable from undecided.
  const propertyDecided = doc.property_assignment_source === "human";
  const categoryOpen = !doc.category_id && doc.cost_category_source !== "human";
  const [quickCreateReviewCategoryOpen, setQuickCreateReviewCategoryOpen] = useState(false);
  const [quickCreateBookingCategoryOpen, setQuickCreateBookingCategoryOpen] = useState(false);

  /**
   * Set the company or the property from the attention card, without opening the Zuordnung editor.
   *
   * Stamps assignment_decided_by, NOT assignment_source: the latter belongs to the pipeline and
   * records HOW the company was resolved (migration 0027), so writing 'human' into it would erase
   * that. The stamp matters either way -- apply_assignment_rules skips a field once a person has
   * decided it, so without it the next "Regeln anwenden" overwrites the assignment just made.
   */
  /**
   * Record that a person looked at a dimension and concluded nothing applies.
   *
   * Writes the provenance stamp and nothing else: there is no code meaning "no property" (unlike
   * companies, where NZO is a real row), so the column stays null and the stamp is what carries
   * the decision. It also stops apply_assignment_rules from filling the field in later and
   * quietly overturning that judgement.
   */
  function assignmentAlsDone(field: "property_code" | "category_id") {
    const stamp =
      field === "category_id"
        ? { cost_category_source: "human" }
        : { property_assignment_source: "human" };
    commitSave(
      stamp as Partial<Document>,
      {},
      [],
      [
        t("documents.detail.eingabe.keineWahlProtokoll", {
          field: t(`documents.detail.field.${field === "category_id" ? "kategorie" : "objekt"}`),
        }),
      ],
      field !== "category_id",
    );
  }

  function categoryLink(target: CostAnalysisCategory) {
    commitSave(
      {
        category_id: target.id,
        // The same provenance stamp `speichern` writes for a hand-picked category, for the same
        // reason: apply_assignment_rules only leaves a field alone once its source is 'human'
        // (migration 0083). Without it the next "Regeln anwenden" -- or a bulk run -- overwrote
        // the link a person had just made, and QuelleBadge went on calling it KI/Regel.
        cost_category_source: "human",
      } as Partial<Document>,
      { category_id: doc.category_id ?? null },
      ["category_id"],
      // Rendered by feldAenderungDe like every other change line, so the persisted history keeps
      // one format instead of one special case that has to be read differently.
      [fieldChangeDe("category_id", doc.category_id, target.id, categoryName)],
      false,
    );
  }

  function commitSave(
    changes: Partial<Document>,
    before: Record<string, unknown>,
    labels: string[],
    changeLines: string[],
    isAssignment: boolean,
  ) {
    /**
     * Which checks this edit fixed, and which it broke again.
     *
     * Nothing about the checks is saved by this screen: they are re-run from the invoice's own
     * data every time anything reads them (see nachpruefung.ts). But a check flipping is a real
     * change to what this screen says, so the history records it, and here is the only place it
     * can be worked out: between the row as it is and the row as it will be.
     */
    const ibanNow = supplier?.iban ?? null;
    const openFields = (b: Document) =>
      new Set(
        checkReasonsDetail(documentRechecked(b, { supplierIban: ibanNow })).map((g) => g.field),
      );
    const openBefore = openFields(doc);
    const openAfter = openFields({ ...doc, ...changes } as Document);
    const fixed = [...openBefore].filter((f) => !openAfter.has(f));
    const back = [...openAfter].filter((f) => !openBefore.has(f));
    // Persisted audit text stays German (tDe, not t) whatever language the reviewer reads in.
    const allLines = [
      ...changeLines,
      ...fixed.map((f) =>
        tDe("documents.detail.historie.pruefungBehoben", { check: checkLabelDe(f, tDe) }),
      ),
      ...back.map((f) =>
        tDe("documents.detail.historie.pruefungZurueck", { check: checkLabelDe(f, tDe) }),
      ),
    ];
    updateDocument.mutate(
      {
        changes,
        // Persisted audit text stays German (do not translate). `daten` keeps the same change
        // machine-readable: `before` and `after` key for key, plus the already-rendered lines, so
        // the detail screen lists them one per row without re-parsing the joined text (a value can
        // itself contain the separator — a business line reads "GB-01 · Vermietung").
        activityLog: {
          type: isAssignment ? "booking" : "change",
          text: allLines.join(" · "),
          data: {
            fields: labels,
            vorher: before,
            nachher: changes as Record<string, unknown>,
            lines: allLines,
            pruefungen_behoben: fixed,
            pruefungen_zurueck: back,
          },
        },
      },
      {
        onSuccess: () => {
          toast.success(t("documents.detail.toast.gespeichert"));
          setReassign(null);
          setEditSection(null);
          emitOnboardingEvent({
            type: "document_updated",
            recordId: doc.id,
            data: documentUpdatedEventData(doc, changes),
          });
        },
        onError: (e) =>
          toast.error(
            t("documents.detail.toast.speichernFehlgeschlagen", {
              error: errorText(e),
            }),
          ),
      },
    );
  }

  function cancel() {
    setForm(formFromDocument(doc));
    setEditSection(null);
  }

  // Escape cancels the active section edit. Skip when a dropdown/dialog is open so Escape first
  // dismisses that overlay (Radix portals it outside this subtree and handles its own Escape);
  // pressing Escape again then cancels the edit.
  useEffect(() => {
    if (!editSection) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const overlayOpen = document.querySelector(
        "[data-radix-popper-content-wrapper], [role='dialog'][data-state='open'], [role='alertdialog'][data-state='open']",
      );
      if (overlayOpen) return;
      cancel();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editSection]);

  // Approval action in progress: return-with-query and reject require a comment, so those two
  // open this dialog first; every other action fires immediately, from a step circle in the
  // header's workflow bar or from the action row underneath it.
  // A second click before the first mutation settles used to fire the action twice -- two writes,
  // two history rows and two toasts. `updateBeleg.isPending` already disables the circle, but it
  // cannot win this race: it only becomes true after React re-renders, and both clicks of a real
  // double-click land in the same frame, before that. A ref flips synchronously inside the click
  // itself, so the second one is refused by the time it arrives.
  const actionRunning = useRef(false);
  const [pendingAction, setPendingAction] = useState<ApprovalAction | null>(null);
  const [actionComment, setActionComment] = useState("");
  const [pendingFinalApprove, setPendingFinalApprove] = useState<ApprovalAction | null>(null);

  // What Lexware is known to reject (the 11 Nov briefing, §2.3): no supplier, no category, a
  // category nobody has mapped to a Lexware posting category yet, no due date (mandatory on an
  // "open" voucher), a negative amount. Checked here, before sending, instead of only finding out
  // from Lexware's own 406 after the fact.
  const lexofficeReadinessIssues = useMemo(() => {
    if (!lexofficeDocumentSyncOn || doc.accounting_external_id || doc.is_demo) return [];
    const issues: { text: string; onFix?: () => void; linkTo?: string }[] = [];
    if (!doc.supplier_id) {
      issues.push({
        text: t("documents.detail.lexoffice.readiness.supplierMissing"),
        onFix: () => jumpZu("lieferant", SUPPLIER_ANCHOR),
      });
    }
    if (!doc.category_id) {
      issues.push({
        text: t("documents.detail.lexoffice.readiness.categoryMissing"),
        onFix: () => jumpZu("uebersicht", PARTICIPANTS_ANCHOR),
      });
    } else if (!category?.lexware_category_id) {
      issues.push({
        text: t("documents.detail.lexoffice.readiness.categoryNotMapped", {
          category: category?.name ?? "",
        }),
        linkTo: "/categories",
      });
    }
    if (!doc.due_date) {
      issues.push({
        text: t("documents.detail.lexoffice.readiness.dueDateMissing"),
        onFix: () => jumpZu("uebersicht", INVOICEDATA_ANCHOR),
      });
    }
    if ((doc.amount_gross ?? 0) < 0) {
      issues.push({
        text: t("documents.detail.lexoffice.readiness.negativeAmount"),
        onFix: () => jumpZu("uebersicht", AMOUNTS_ANCHOR),
      });
    }
    return issues;
    // jumpZu is a plain, unmemoized function recreated every render; depending on it would make
    // this list recompute every render too, which defeats the memo for no benefit, since its
    // own identity is never what changes this list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    lexofficeDocumentSyncOn,
    doc.accounting_external_id,
    doc.is_demo,
    doc.supplier_id,
    doc.category_id,
    doc.due_date,
    doc.amount_gross,
    category,
    t,
  ]);

  function runApprovalAction(action: ApprovalAction, comment: string) {
    if (actionRunning.current) return;
    actionRunning.current = true;
    const label = approvalActionLabelDe(action.id);
    const text = comment.trim() ? `${label}: ${comment.trim()}` : label;
    // The id the notification producer addresses (migration 20260901160500), plus the display name
    // the history list and the "returned to me" bucket have always printed. Both, because rows
    // written before this carry only the name and the readers still have to render them.
    const returnedToId =
      action.id === "return_with_query"
        ? approvalQueryTarget(approvalRuleQ.data ?? null, actingAs)
        : null;
    const returnedTo = peopleName(returnedToId);
    // Who approved, as a key rather than a name. The two-person rule compares the payer against
    // this, and it has to be cleared the moment the invoice leaves the approved state -- otherwise
    // a rejected-then-reapproved invoice still names whoever approved it the first time.
    const approvedBy = action.nextStatus === "approved_final" ? (appUserId ?? null) : null;
    const promise = updateDocument.mutateAsync({
      // Every remaining action is a plain move along the chain. The one that also cleared
      // paid_at was 'payment_failed', and nobody marks a payment failed by hand any more.
      changes: { workflow_status: action.nextStatus, approved_by: approvedBy },
      activityLog: {
        type: action.type,
        text,
        data: {
          ...(returnedTo ? { returned_to: returnedTo } : {}),
          ...(returnedToId ? { recipient_user_id: returnedToId } : {}),
          // The action and its comment as DATA, next to the German `text` above rather than
          // instead of it. `text` stays exactly as it was -- it is the audit record and it is
          // deliberately German -- but it is also the only thing the history list had to render,
          // so an English reader got a German sentence under an English heading. With the id
          // stored, the list can translate; rows written before this keep falling back to `text`.
          action: action.id,
          // Where it landed. `aktion` says what was clicked; this says what the invoice
          // BECAME, which is what "Time per step" needs to chain its rows together -- without
          // it every point was named after its event type, so three corrections in a row read
          // "Status manually corrected → Status manually corrected → Status manually corrected".
          nach: action.nextStatus,
          ...(comment.trim() ? { comment: comment.trim() } : {}),
          // Who the approval was given AS. `actor` on the history row is the logged-in account,
          // which is the right thing to hold someone to, but the chain itself is name-based
          // (useActingAs lets one account act as any approver), so the actor alone never said
          // which step of the chain a row belonged to. Recording both makes the trail answerable:
          // who clicked, and in whose place.
          handelnd_als: actingAs?.name ?? null,
          // The id, not a coarse tier. The old `handelnd_als_rolle` recorded the approvers
          // table's assistant/manager label, which was a stale copy of a permission and is gone
          // with that table; an account reference is what actually identifies the step.
          handelnd_als_id: actingAs?.id ?? null,
        },
      },
    });

    // toast.promise tracks the request live (loading → success/error) instead of a single toast
    // that only ever appears once the request is already done, which read as nothing happening
    // for however long the save actually took.
    toast.promise(promise, {
      loading: t("documents.detail.toast.statusWirdGesetzt"),
      success: () =>
        t("documents.detail.toast.statusGesetzt", {
          label: t(`documents.workflow.${action.nextStatus}`),
        }),
      error: (e) => t("documents.detail.toast.fehlgeschlagen", { error: errorText(e) }),
    });

    promise
      .then(() => {
        setPendingAction(null);
        setActionComment("");
        emitOnboardingEvent({
          type: "document_status_changed",
          recordId: doc.id,
          data: { actionId: action.id, nextStatus: action.nextStatus },
        });
        if (action.nextStatus === "approved_final" && lexofficeDocumentSyncOn) {
          // The push itself runs async, outside this request — this is the one refetch that
          // lets the sync card resolve to a real answer on its own, the same way it already
          // does after a manual retry, instead of staying on "pending" until something else
          // happens to refetch the document.
          window.setTimeout(() => {
            void queryClient.invalidateQueries({ queryKey: ["beleg", doc.id] });
          }, 3000);
        }
      })
      .catch(() => {
        // Already reported by toast.promise above; nothing further to do here.
      })
      .finally(() => {
        // Released whichever way it went, so a failed action can be retried immediately.
        actionRunning.current = false;
      });
  }

  function onApprovalAction(action: ApprovalAction) {
    if (action.requiresComment) {
      setPendingAction(action);
      return;
    }
    if (
      action.nextStatus === "approved_final" &&
      requireCompanyBeforeFinalApprove &&
      !doc.company_id
    ) {
      toast.error(t("documents.detail.workflow.companyRequiredForFinalApprove"));
      return;
    }
    if (action.nextStatus === "approved_final" && lexofficeDocumentSyncOn && !doc.is_demo) {
      if (lexofficeReadinessIssues.length > 0) {
        toast.error(t("documents.detail.lexoffice.readiness.blocked"));
        return;
      }
      setPendingFinalApprove(action);
      return;
    }
    runApprovalAction(action, "");
  }

  // Manual correction — fixes an accidental click by setting workflow_status directly to any
  // status, bypassing the gated actions entirely (so it also works to undo a terminal state like
  // 'rejected', which nextLegalActions otherwise blocks everything on). Confirmed before applying
  // so the fix itself can't be another accidental click. 'not_relevant' is excluded — that has
  // its own dedicated flow (useSetNotRelevant/useClearNotRelevant) which also updates the mailbox
  // return flags; setting the raw column here would desync those.
  const [pendingCorrection, setPendingCorrection] = useState<WorkflowStatus | null>(null);
  // Undoing a payment has to say why, and that reason is kept: it is what the workflow
  // history shows under "Grund", and what the tax adviser reads later.
  const [correctionReason, setCorrectionReason] = useState("");

  // H8 (client meeting 09.09.2026): somebody marks an invoice paid, finds out later it was not, and
  // corrects the status back. Fabian was explicit that the payment link has to come off WITH the
  // reversal -- otherwise the invoice reads as unpaid while the bank transaction still reads as
  // reconciled against it, and the next import has nothing left to match.
  //
  // The rule lives in src/kit so every Hub answers it the same way; the chain differs per repo
  // (Immonetz has an extra approval step), which is why it takes WORKFLOW_REIHENFOLGE as an
  // argument rather than assuming one.
  const correctionUnlinkMatch = useUnlinkMatch();
  const confirmedMatches = (headerMatchesQ.data ?? []).filter((m) => m.status === "confirmed");
  const { mayPay: canSelfPay, reason: noPaymentRightCorrection } = usePaymentRight();
  const correctionTriggersPayment =
    pendingCorrection != null &&
    confirmedMatches.length > 0 &&
    releasesPaymentLink(wf, pendingCorrection, WORKFLOW_ORDER);

  // Moving an invoice back down the bar (client meeting 09.09.2026). Two different decisions wear
  // the same gesture, and the kit keeps them apart so every Hub answers identically:
  //
  //   before payment  an approval is taken back. Anyone who may approve; nothing else happens.
  //   at "Bezahlt"    a payment is undone. Only somebody who may move money, it has to say why,
  //                   and the confirmed bank transactions come off with it.
  //
  // Past "Bezahlt" nothing is offered: those records have gone to DATEV and are not coming back.
  const stepBack = backwardsTargets(wf, WORKFLOW_ORDER, {
    mayApprove: canApprove,
    mayPay: canAlsPerson(PERMISSIONS.paymentsWrite),
  });

  // WHO THE CHANGE WAS MADE AS, for every workflow write -- not just the approval actions.
  // Only runApprovalAction recorded this, so a correction, a withdrawn payment or an assignment
  // taken while standing in for somebody came out of the history looking like the signed-in
  // account's own work. Selecting a person and acting twice produced two rows that disagreed.
  const actingAlsData = actingAs
    ? { handelnd_als: actingAs.name ?? null, handelnd_als_id: actingAs.id ?? null }
    : {};
  async function runCorrection(target: WorkflowStatus, reason: string | null) {
    if (target === "approved_final" && requireCompanyBeforeFinalApprove && !doc.company_id) {
      toast.error(t("documents.detail.workflow.companyRequiredForFinalApprove"));
      return;
    }
    // Before the status moves, not after: if the unlink fails the invoice must not be
    // left claiming it is unpaid while the transaction still points at it.
    if (releasesPaymentLink(wf, target, WORKFLOW_ORDER)) {
      try {
        for (const match of confirmedMatches) {
          await correctionUnlinkMatch.mutateAsync({
            matchId: match.id,
            documentId: doc.id,
            // Persisted audit text stays German (do not translate).
            reason: `Statuskorrektur ${workflowLabelDe(wf)} \u2192 ${workflowLabelDe(target)}`,
          });
        }
      } catch (e) {
        toast.error(t("documents.detail.toast.fehlgeschlagen", { error: errorText(e) }));
        return;
      }
    }
    // 'bezahlt'/'handed_over' are otherwise DB-trigger-derived only (migrations 0036/0038,
    // fire on paid_at/handed_over_at null→non-null) — correcting the raw column here must
    // keep those checkbox fields in step, or they desync: correcting FORWARD past one without a
    // real event leaves it null forever (the trigger can never re-fire); correcting BACKWARD past
    // one leaves it stale (blocking a later real event's null→non-null edge from ever firing).
    // Ranked by position in the main chain (WORKFLOW_REIHENFOLGE) so this holds for every
    // transition, not just to/from 'bezahlt' — 'rejected' (not in that array, indexOf = -1)
    // ranks below 'received', so correcting a paid/handed-over invoice to rejected also clears
    // both, matching "this never should have progressed".
    const targetRank = WORKFLOW_ORDER.indexOf(target as (typeof WORKFLOW_ORDER)[number]);
    const currentRank = WORKFLOW_ORDER.indexOf(wf as (typeof WORKFLOW_ORDER)[number]);
    const paidRank = WORKFLOW_ORDER.indexOf("paid");
    const handOverRank = WORKFLOW_ORDER.indexOf("handed_over");

    const paymentSync =
      targetRank >= paidRank && !doc.paid_at
        ? {
            paid_at: new Date().toISOString(),
            paid_source: "manual" as const,
            lexoffice_open_amount: 0,
          }
        : targetRank < paidRank && currentRank >= paidRank
          ? { paid_at: null, paid_source: null }
          : {};
    const datevSync =
      targetRank >= handOverRank && !doc.handed_over_at
        ? { handed_over_at: new Date().toISOString() }
        : targetRank < handOverRank && currentRank >= handOverRank
          ? { handed_over_at: null }
          : {};
    updateDocument.mutate(
      {
        changes: { workflow_status: target, ...paymentSync, ...datevSync },
        activityLog: {
          type: "correction",
          // Persisted audit text stays German (do not translate).
          text: reason
            ? `Manuell korrigiert: ${workflowLabelDe(wf)} → ${workflowLabelDe(target)} – ${reason}`
            : `Manuell korrigiert: ${workflowLabelDe(wf)} → ${workflowLabelDe(target)}`,
          // The two ends of the move as STATUS CODES, so the history list can name them in the
          // reader's language and, more to the point, name them at all: "Status manually
          // corrected" on its own says that something was overridden but not to what, which is
          // the only part anybody reads this row to find out. `text` above is untouched -- it is
          // the German audit record. Rows written before this fall back to it.
          data: {
            korrektur_von: wf,
            korrektur_nach: target,
            ...actingAlsData,
            // The key verlaufKommentar() reads, so the reason renders under
            // "Grund" in the workflow history without a change there.
            ...(reason ? { kommentar: reason } : {}),
          },
        },
      },
      {
        onSuccess: () => {
          toast.success(
            t("documents.detail.toast.statusGesetzt", { label: t(`documents.workflow.${target}`) }),
          );
          setPendingCorrection(null);
          setCorrectionReason("");
        },
        onError: (e) =>
          toast.error(
            t("documents.detail.toast.fehlgeschlagen", {
              error: errorText(e),
            }),
          ),
      },
    );
  }

  function setAssignment(userId: string) {
    const value = userId === "__none" ? null : userId;
    // Reopening the detail page and reclicking the same already-set value must not append a
    // "Zuweisung entfernt"/"Zugewiesen an X" audit line — nothing actually changed.
    if (value === (doc.assigned_user_id ?? null)) return;
    const name = peopleName(value);
    updateDocument.mutate(
      {
        changes: { assigned_user_id: value },
        // Persisted audit text stays German.
        activityLog: {
          type: "assigned",
          text: value ? `Zugewiesen an ${name}` : "Zuweisung entfernt",
          // What notify_event_from_history() reads to address the notification (migration
          // 20260901160500). Without it the trigger falls back to matching `assigned_to` by name
          // against app_users, which is the fragile path this whole change removes -- and for an
          // un-assignment there is deliberately nobody to tell.
          data: value ? { recipient_user_id: value, assigned_to: name } : null,
        },
      },
      {
        onSuccess: () =>
          toast.success(
            value
              ? t("documents.detail.toast.zugewiesenAn", { name: name ?? "" })
              : t("documents.detail.toast.zuweisungEntfernt"),
          ),
        onError: (e) =>
          toast.error(
            t("documents.detail.toast.fehlgeschlagen", {
              error: errorText(e),
            }),
          ),
      },
    );
  }

  async function setPaid(checked: boolean) {
    // Turning the switch OFF has to undo what turning it on did, and until now it only did half.
    // paid_at going null -> non-null advances workflow_status to 'bezahlt' through
    // advance_workflow_on_payment(), and that trigger has no reverse: it fires on null -> non-null
    // only. So clearing paid_at on its own left the invoice standing at "Bezahlt" in the chain with
    // no payment behind it, and nothing in the workflow history saying the mark had been withdrawn.
    // The status is walked back here, in the same mutation as the clear, exactly the way
    // payment_failed already does it for a failed transfer.
    //
    // Guarded on 'bezahlt': once an invoice has moved on to DATEV or been closed, removing a paid
    // mark is not a reason to drag it back through the chain -- that is a correction for a
    // super_admin to make deliberately, not a side effect of a switch.
    const withdrawal = !checked && doc.workflow_status === "paid";

    // H8 (client meeting 09.09.2026). This switch is the path anybody holding invoices.pay takes
    // to say an invoice was not paid after all, and it walks the status back from 'bezahlt' on its
    // own. The confirmed bank transaction has to come off with it: leaving it linked means the
    // invoice reads as unpaid while the transaction still reads as reconciled against it, and the
    // next bank import has nothing left to match. Same rule as the super-admin correction, which
    // is why both ask the kit rather than each deciding for itself.
    if (withdrawal && releasesPaymentLink(wf, "in_review", WORKFLOW_ORDER)) {
      try {
        for (const match of confirmedMatches) {
          await correctionUnlinkMatch.mutateAsync({
            matchId: match.id,
            documentId: doc.id,
            // Persisted audit text stays German (do not translate).
            reason: "Bezahlt-Markierung entfernt",
          });
        }
      } catch (e) {
        toast.error(t("documents.detail.toast.fehlgeschlagen", { error: errorText(e) }));
        return;
      }
    }
    updateDocument.mutate(
      {
        // paid_source marks this as a human decision, so the bank-match trigger (migration 0024)
        // never clears it again when coverage drops. Only a paid_at it set itself is withdrawn.
        changes: {
          paid_at: checked ? new Date().toISOString() : null,
          paid_source: checked ? "manual" : null,
          ...(checked ? { lexoffice_open_amount: 0 } : {}),
          // `already_paid` goes with it. It is the flag saying no company bank transaction can
          // ever settle this, and it is what keeps the invoice out of Offene Posten. Withdrawing
          // the paid mark while leaving the flag standing would send the invoice back to In
          // Prüfung as unpaid AND keep it invisible in the open items -- owed to the supplier and
          // listed nowhere.
          ...(withdrawal ? { workflow_status: "in_review" as const, already_paid: null } : {}),
        },
        // Persisted audit text stays German.
        // `korrektur` rather than `aenderung`, and only for the withdrawal: it is the type for
        // "workflow_status set directly, outside the gated actions", which is what this is -- and
        // it is one of APPROVAL_VERLAUF_TYPES, so the row lands in the Workflow-history timeline
        // instead of the general history nobody reads for chain movements. `nach` is what
        // verlaufZielStatus() reads to title the row with the state reached.
        activityLog: withdrawal
          ? {
              type: "correction",
              text: "Manuelle Bezahlt-Markierung entfernt, Status zurück auf In Prüfung",
              data: { nach: "in_review", ...actingAlsData },
            }
          : {
              type: "change",
              text: checked
                ? "Manuell als bezahlt markiert"
                : "Manuelle Bezahlt-Markierung entfernt",
            },
      },
      {
        onError: (e) =>
          toast.error(
            t("documents.detail.toast.fehlgeschlagen", {
              error: errorText(e),
            }),
          ),
      },
    );
  }

  function noteSave() {
    if (!note.trim()) return;
    addNote.mutate(note.trim(), {
      onSuccess: () => {
        toast.success(t("documents.detail.toast.notizGespeichert"));
        setNote("");
      },
      onError: (e) =>
        toast.error(
          t("documents.detail.toast.fehlgeschlagen", {
            error: errorText(e),
          }),
        ),
    });
  }

  // Run the stored rules against this receipt. The RPC decides what it may touch, so the result
  // is reported field by field rather than as a blanket "done": a run that changed nothing because
  // a person already decided everything is a success, but a different one, and saying "2 fields
  // updated" when 2 were skipped would be a lie the user cannot check.
  function rulesApply() {
    applyRules.mutate(doc.id, {
      onSuccess: (res) => {
        if (res.changed.length === 0 && res.skipped.length === 0) {
          toast.info(t("documents.detail.regel.keineTreffer"));
        } else if (res.changed.length === 0) {
          toast.info(t("documents.detail.regel.nurUebersprungen", { count: res.skipped.length }));
        } else {
          toast.success(
            t("documents.detail.regel.angewendet", {
              count: res.changed.length,
              skipped: res.skipped.length,
            }),
          );
        }
      },
      onError: (e) =>
        toast.error(
          t("documents.detail.regel.fehlgeschlagen", {
            error: errorText(e),
          }),
        ),
    });
  }

  function notRelevant() {
    setNotRelevant.mutate(notRelevantReason.trim(), {
      onSuccess: () => {
        toast.success(t("documents.detail.action.nichtRelevantOk"));
        setNotRelevantReason("");
        emitOnboardingEvent({ type: "document_not_relevant_set", recordId: doc.id });
      },
      onError: (e) =>
        toast.error(
          t("documents.detail.toast.fehlgeschlagen", {
            error: errorText(e),
          }),
        ),
    });
  }

  function confirmArchive() {
    archive.mutate(archiveHint.trim(), {
      onSuccess: () => {
        toast.success(t("documents.detail.action.archivierenOk"));
        setArchiveHint("");
      },
      onError: (e) =>
        toast.error(
          t("documents.detail.toast.fehlgeschlagen", {
            error: errorText(e),
          }),
        ),
    });
  }

  function discard() {
    // Persisted reason (loesch_grund) stays German.
    softDelete.mutate("Verworfen — kein Beleg", {
      onSuccess: () => {
        toast.success(t("documents.detail.toast.verworfen"));
        // The receipt is gone, so the open edit is moot. Without this the blocker asked about
        // unsaved changes to a deleted record, and "Weiter bearbeiten" cancelled the redirect and
        // left the reviewer sitting on it.
        ownNavigation.current = true;
        setEditSection(null);
        navigate({ to: "/incoming-invoices" });
      },
      onError: (e) =>
        toast.error(
          t("documents.detail.toast.verwerfenFehlgeschlagen", {
            error: errorText(e),
          }),
        ),
    });
  }

  // Document-level actions. In the header row rather than a bar under the page: they act on the
  // document as a whole, so they belong with its title, not after 2,000 pixels of detail.
  //
  // Behind a ⋮ menu rather than four buttons in a row. All four are rare -- two only appear in one
  // status each -- so the header was sized for controls most people never press, and the two
  // destructive ones sat at the same weight as everything else.
  //
  // The dialogs are CONTROLLED and rendered outside the menu, rather than wrapped in
  // AlertDialogTrigger inside a menu item: selecting an item closes the menu, which unmounts its
  // children, so a trigger nested in there takes the dialog down with it before it can open.
  /**
   * Who you are acting as — a workflow CONTROL, so it sits under the workflow bar rather than in
   * the Workflow tab. It decides which steps the chain offers you, which makes it a setting for
   * the bar directly above it, not a field on a tab you have to open to discover why the bar looks
   * the way it does.
   *
   * Only a super admin gets to CHOOSE. For anyone else this was a free pick of any approver in the
   * house, kept in localStorage and never checked server-side — an assistant could approve as a
   * manager by selecting them in a dropdown. Everyone else sees the identity they are matched to
   * and nothing to change it with. Super admins keep it switchable at any time, because testing
   * the chain end to end is exactly their job, so it renders whether or not `actingAs` resolved.
   */
  // Null when there IS something to do, and in super-admin mode, where the whole ladder is
  // clickable and an explanation for absent buttons would contradict it.
  const noActionsText =
    legalActions.length === 0 && !superAdminMode
      ? noActionsReason
        ? t(`documents.detail.keineAktionen.${noActionsReason.key}`, {
            names: noActionsReason.names ?? "",
          })
        : t("documents.detail.keineAktionen.keineSchritte")
      : null;

  const actingAsControl = canActAls ? (
    <LabelledSelect
      label={t("documents.detail.workflow.actingAsChoose")}
      // THE VALUE HAS TO BE ONE OF THE OPTIONS, or the select renders blank. With nothing chosen
      // yet, `actingAs` is the signed-in person -- and a super admin is filtered out of the list
      // below, so their own id matched no option and the control came up empty: it never said who
      // you were acting as, and the default state had no representation at all. Anyone who is not
      // selectable (yourself included) maps onto the ACTING_AS_NONE entry, which is exactly what
      // that entry means.
      value={
        actingAs && selectablePeople.some((p) => p.id === actingAs.id)
          ? actingAs.id
          : ACTING_AS_NONE
      }
      onValueChange={chooseActingAs}
      options={[
        // The owner account itself, and the way INTO super-admin mode (see `superAdminModus`).
        // It read "(nobody)" before, which describes the mechanism rather than the situation: the
        // super admin has not become nameless, they are acting as themselves, outside the
        // approval chain. It also cannot be an absent key -- an empty override falls through
        // to "me".
        {
          value: ACTING_AS_NONE,
          label: t("documents.detail.workflow.alsSuperAdmin"),
        },
        ...selectablePeople.map((p) => ({ value: p.id, label: peopleLabel(p) })),
      ]}
    />
  ) : null;

  /**
   * Zugewiesen an. Gated on `invoices.assign`: assigning is a dispatcher's job, not a reviewer's —
   * it says who should pick this up, and letting anyone re-point it at anyone turns a queue into a
   * way to hand your own work to somebody else.
   *
   * An assignment ADDS an actor. The assignee may act on this receipt even when the resolved rule
   * names other people, which makes it the escape hatch when a rule points at somebody who cannot
   * act. It also NOTIFIES them (migration 20260901160500) — before that, the only way to find out
   * you had been handed a receipt was to open the one you did not know existed.
   *
   * Verantwortlich used to sit beside it, derived from the rule. It was removed: it repeated what
   * the workflow ladder already shows, and read as a contradiction next to an assignment pointing
   * somewhere else. The derivation itself stays — responsibleApprover still drives the
   * deactivated/overdue warnings on this tab and the Verantwortlich column on the invoice list.
   */
  const assignmentControl = canAssign ? (
    <LabelledSelect
      label={t("documents.detail.workflow.assignedTo")}
      value={doc.assigned_user_id ?? "__none"}
      onValueChange={setAssignment}
      placeholder={t("documents.detail.workflow.nobody")}
      options={[
        { value: "__none", label: t("documents.detail.workflow.nobody") },
        ...assignablePeople.map((p) => ({ value: p.id, label: peopleLabel(p) })),
        // An existing assignment pointing at a deactivated account -- or at yourself, from before
        // this filter -- stays selectable, so the field does not look broken and the current value
        // is not silently rewritten on the next save. Not offered as a choice going forward.
        ...(doc.assigned_user_id && !assignablePeople.some((p) => p.id === doc.assigned_user_id)
          ? [
              {
                value: doc.assigned_user_id,
                label: peopleName(doc.assigned_user_id) ?? t("documents.detail.workflow.unbekannt"),
              },
            ]
          : []),
      ]}
    />
  ) : null;

  async function linkCopy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success(t("documents.detail.action.linkKopiert"));
    } catch {
      toast.error(t("common.copy.failed"));
    }
  }

  // Return-with-query, Reject and Pay now, up on the title line. Approving stays on the ladder:
  // the step a click lands on depends on the person, and a single button cannot say that.
  const headerActions = (
    <>
      {legalActions.length > 0 && (
        <ActionButtons
          disabled={updateDocument.isPending}
          onAction={(id) => {
            const action = secondaryActions.find((a) => a.id === id);
            if (action) onApprovalAction(action);
          }}
          actions={secondaryActions.map((action) => ({
            id: action.id,
            icon: APPROVAL_ACTION_ICON[action.id],
            label: t(`documents.workflow.actions.${action.id}`),
            destructive: action.id === "reject",
          }))}
        />
      )}
      {wf === "approved_final" &&
        !doc.paid_at &&
        !paymentsHandledExternally &&
        doc.supplier_id &&
        supplier && (
          <Button size="sm" className="gap-2" onClick={() => jumpZu("zahlung", TRANSFER_ANCHOR)}>
            <Send className="size-4" />
            {t("documents.detail.lieferant.zahlung.jetztBezahlen")}
          </Button>
        )}
    </>
  );

  const documentActions = (
    <>
      <IconMenu
        label={t("documents.detail.action.mehr")}
        className="size-8"
        tourId="invoice-detail-more-menu"
        onSelect={(id) => {
          if (id === "linkKopieren") linkCopy();
          else if (id === "regelnAnwenden") rulesApply();
          else if (id === "nichtRelevantZurueck")
            clearNotRelevant.mutate(undefined, {
              onSuccess: () => toast.success(t("documents.detail.action.nichtRelevantZurueckOk")),
            });
          else if (id === "nichtRelevant") setActionDialog("nichtRelevant");
          else if (id === "archivZurueck")
            unarchive.mutate(undefined, {
              onSuccess: () => toast.success(t("documents.detail.action.archivZurueckOk")),
            });
          else if (id === "archivieren") setActionDialog("archivieren");
          else if (id === "ping") setPingOpen(true);
          else if (id === "verwerfen") setActionDialog("verwerfen");
        }}
        items={[
          { id: "linkKopieren", icon: Link2, label: t("documents.detail.action.linkKopieren") },
          // No confirmation dialog: the RPC cannot touch a human-set value, so the worst case is
          // that it changes an AI guess, and every change is logged and reversible by editing the
          // field. Gating a safe, audited action behind a dialog trains people to click through
          // dialogs, which is what makes the genuinely destructive ones dangerous.
          {
            id: "regelnAnwenden",
            icon: Wand2,
            label: t("documents.detail.regel.anwenden"),
            disabled: applyRules.isPending,
            separatorBefore: true,
          },
          // Nicht relevant: ein echter Beleg, aber nicht unserer -- geht zurück ins Postfach.
          doc.not_relevant_at
            ? {
                id: "nichtRelevantZurueck",
                icon: Undo2,
                label: t("documents.detail.action.nichtRelevantZurueck"),
                disabled: clearNotRelevant.isPending,
                separatorBefore: true,
              }
            : {
                id: "nichtRelevant",
                icon: MailQuestion,
                label: t("documents.detail.action.nichtRelevant"),
                separatorBefore: true,
              },
          // Archivieren: falsch eingesammelter Beleg, bleibt mit Warnhinweis erhalten.
          doc.archived_at
            ? {
                id: "archivZurueck",
                icon: ArchiveRestore,
                label: t("documents.detail.action.archivZurueck"),
                disabled: unarchive.isPending,
              }
            : {
                id: "archivieren",
                icon: Archive,
                label: t("documents.detail.action.archivieren"),
                destructive: true,
              },
          ...(pingRecipient.length > 0
            ? [{ id: "ping", icon: BellRing, label: t("ping.action") }]
            : []),
          ...(doc.status === "needs_review"
            ? [
                {
                  id: "verwerfen",
                  icon: X,
                  label: t("documents.detail.action.verwerfen"),
                  destructive: true,
                },
              ]
            : []),
        ]}
      />

      <PingDialog
        kind="invoice"
        id={doc.id}
        recipients={pingRecipient}
        open={pingOpen}
        onOpenChange={setPingOpen}
      />

      {/* The dialogs themselves, unchanged in wording and effect -- only the trigger moved. */}
      <AlertDialog
        open={actionDialog === "nichtRelevant"}
        onOpenChange={(o) => !o && setActionDialog(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("documents.detail.action.nichtRelevantTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("documents.detail.action.nichtRelevantDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input
            value={notRelevantReason}
            onChange={(e) => setNotRelevantReason(e.target.value)}
            placeholder={t("documents.detail.action.grundPlaceholder")}
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={setNotRelevant.isPending}>
              {t("documents.detail.action.abbrechen")}
            </AlertDialogCancel>
            <AlertDialogAction disabled={setNotRelevant.isPending} onClick={notRelevant}>
              {t("documents.detail.action.nichtRelevantConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={actionDialog === "archivieren"}
        onOpenChange={(o) => !o && setActionDialog(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("documents.detail.action.archivierenTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("documents.detail.action.archivierenDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input
            value={archiveHint}
            onChange={(e) => setArchiveHint(e.target.value)}
            placeholder={t("documents.detail.action.hinweisPlaceholder")}
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={archive.isPending}>
              {t("documents.detail.action.abbrechen")}
            </AlertDialogCancel>
            <AlertDialogAction disabled={archive.isPending} onClick={confirmArchive}>
              {t("documents.detail.action.archivierenConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={actionDialog === "verwerfen"}
        onOpenChange={(o) => !o && setActionDialog(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("documents.detail.action.verwerfenTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("documents.detail.action.verwerfenDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={softDelete.isPending}>
              {t("documents.detail.action.abbrechen")}
            </AlertDialogCancel>
            <AlertDialogAction disabled={softDelete.isPending} onClick={discard}>
              {t("documents.detail.action.verwerfenConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );

  return (
    <div>
      {/* Kopf. A bordered card rather than loose content on the page background: it is one
          block of information about one document, and the separators inside it only read as
          divisions of something if that something has an edge. */}
      {/* A warm wash at the top, fading to card white by the time the ladder starts. The identity
          block (supplier, number, total, the status chips) sits in the tint, which is what gives
          this card the weight of a page header rather than of the first of eight identical white
          panels. It fades out on purpose: the ladder's dots and the current step's halo read
          better against a flat background. */}
      {/* Why this person is here. Somebody sent them to this invoice with a note, and without this
          the note stays behind in the bell on the screen they came from. Above the header card
          because it explains the whole page, and it renders nothing when nothing is waiting. */}
      <PingNotice kind="invoice" id={doc.id} />

      <div
        data-tour="invoice-detail-header"
        className="rounded-xl border border-brand-soft/35 bg-gradient-to-b from-brand-wash/70 via-card via-40% to-card p-5"
      >
        <div className="min-w-0">
          {/* Actions ON the invoice -- apply rules, hand back to the mailbox, archive -- as opposed
              to the workflow actions below, which move it along the approval chain. Up here, away
              from the figures: a menu sitting directly above a total reads as acting on the total. */}
          <div className="flex items-center justify-between gap-4">
            <Link
              to="/incoming-invoices"
              search={listSearch}
              className="inline-flex items-center gap-1.5 text-base text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-4" /> {t("documents.detail.back")}
            </Link>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {headerActions}
              {documentActions}
            </div>
          </div>

          {/* Identity left, money right, and the two columns aligned at their BOTTOM rather than
              their top. That is what keeps the due date level with the review and reconciliation
              chips no matter what else is in the column: an overdue warning appears ABOVE the due
              date and pushes the stack upward, instead of shoving the date down out of line with
              the chips. Top-aligned, the right column's last row moved every time its contents
              changed, and no fixed margin can chase that. */}
          <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div className="min-w-0">
              <h1
                data-focus="record"
                className="min-w-0 break-words text-2xl font-semibold tracking-tight text-foreground sm:max-w-[40ch]"
              >
                {/* Two different things wear this heading: a supplier the invoice is LINKED to, or
                    the issuer name the extraction read off the letterhead and never matched to one.
                    They look identical and behave differently -- only the first is clickable, and
                    only the first has master data behind it -- so the label says which. */}
                <InfoTip
                  label={
                    supplier
                      ? t("documents.detail.tip.lieferant")
                      : t("documents.detail.tip.rechnungssteller")
                  }
                >
                  {supplier ? (
                    <Link
                      to="/suppliers/$id"
                      params={{ id: supplier.id }}
                      className="underline-offset-4 hover:underline"
                    >
                      {issuerName}
                    </Link>
                  ) : (
                    <span>{issuerName}</span>
                  )}
                </InfoTip>
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-base text-muted-foreground">
                <InfoTip label={t("documents.detail.tip.rechnungsnummer")}>
                  <span className="font-mono">
                    {doc.invoice_number ?? t("documents.detail.ohneNr")}
                  </span>
                </InfoTip>
                {doc.invoice_number && (
                  <CopyButton
                    value={doc.invoice_number}
                    label={t("documents.detail.field.rechnungsnummer")}
                    className="size-6"
                  />
                )}
                {companyName && (
                  <>
                    <span aria-hidden="true">·</span>
                    {/* The company's NAME; the code is an internal handle and lives in the
                        explanation rather than on screen. */}
                    <InfoTip label={t("documents.detail.tip.gesellschaft")}>
                      <span>{companyName}</span>
                    </InfoTip>
                  </>
                )}
                {/* The gross total sits with the identity, not opposite it. VAT moved out
                    entirely: it is one line of the Beträge card, where it reads as part of the
                    calculation rather than as a third fact about the document. */}
                <span aria-hidden="true">·</span>
                <InfoTip label={t("documents.detail.tip.brutto")}>
                  <span className="text-lg font-semibold tabular-nums text-foreground">
                    {formatMoney(doc.amount_gross, doc.currency)}
                  </span>
                </InfoTip>
                {!isIncomingInvoice(doc.document_type) && (
                  <DocumentTypeBadge documentType={doc.document_type} />
                )}
                {/* 'query' is the one workflow status the ladder cannot draw: it is a loop
                    back to the review step, not a stage of its own, so the bar marks the invoice
                    as sitting on "In Prüfung" and nothing anywhere said a query was open. The
                    invoice LIST says so plainly (WorkflowBadge on workflow_status), so a reader
                    coming from a row marked "Rückfrage" opened the invoice and lost the fact. Same
                    badge, same colour, stated where it went missing. */}
                {wf === "query" && (
                  <button
                    type="button"
                    onClick={() => jumpZu("freigabe", QUERY_ANCHOR)}
                    aria-label={t("documents.detail.rueckfrageOffen")}
                    className="cursor-pointer rounded-md transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
                  >
                    <WorkflowBadge status="query" />
                  </button>
                )}
              </div>
              {/* Read with the identity above it, not stranded under the ladder: whether a person still has to look at the
                extraction, and whether the bank agrees. Confidence is a subordinate clause on the
                review chip, not a headline metric of its own. */}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  {/* Says WHY, not what the chip is called. "Review needed" next to a chip reading
                      "Needs review" is a tautology; the reasons are the thing worth surfacing, and
                      they are already computed for the box further down. */}
                  {/* The tooltip no longer reprints the first four reasons with a "+N more"
                      underneath. Clicking the chip opens the panel that lists ALL of them, with
                      the failing field named and a jump link to it -- so the hover was a worse
                      copy of what the click gives you, and the "+3 more" line advertised that it
                      was. It now says the verdict and what the click does, which is the one thing
                      the panel cannot say before it is open. Two lines, same shape as the
                      reconciliation chip beside it. */}
                  {checkReasonsText.length > 0 ? (
                    <InfoTipButton
                      onClick={showReview}
                      label={
                        <>
                          <div className="font-medium">
                            {t("documents.detail.tip.reviewBefund", {
                              count: checkReasonsText.length,
                            })}
                          </div>
                          <div className="mt-1 text-sm opacity-80">
                            {t("documents.detail.tip.reviewOeffnen")}
                          </div>
                        </>
                      }
                    >
                      <ReviewBadge
                        reasonCount={checkReasonsText.length}
                        unchecked={withoutChecks(doc)}
                        status={doc.status}
                      />
                    </InfoTipButton>
                  ) : (
                    <Tooltip>
                      {/* asChild with a bare span: the chip keeps its own shape and stays out of
                          the tab order, which is what "not a control" means to a keyboard. */}
                      <TooltipTrigger asChild>
                        <span className="inline-flex">
                          <ReviewBadge
                            reasonCount={checkReasonsText.length}
                            unchecked={withoutChecks(doc)}
                            status={doc.status}
                          />
                        </span>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-[18rem]">
                        {/* With the count where the pipeline reported one: "Alle 14 Prüfungen
                            bestanden" stands behind the verdict in a way the bare sentence does
                            not. Falls back to the sentence for a receipt whose validation is only
                            the old flat gates, where there is no honest number to name. */}
                        {checks.passed.length > 0
                          ? t("documents.detail.tip.reviewAlleBestanden", {
                              count: checks.passed.length,
                            })
                          : t("documents.detail.tip.reviewOhneBefund")}
                      </TooltipContent>
                    </Tooltip>
                  )}
                </span>
                {/* The badge IS the way into the reconciliation tab. It states one of four things
                    -- nothing matched, a suggestion is waiting, partly covered, fully covered --
                    and every one of them is acted on in the same place, so making the reader hunt
                    for the tab was a step with no decision in it. */}
                {!paymentsHandledExternally && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => jumpZu("zahlung", MATCHING_ANCHOR)}
                        aria-label={t("documents.detail.abgleichTip.oeffnen")}
                        // brightness, not a colour swap: the badge's own background and label move
                        // together, so the hover is visible and the text stays as readable as it was
                        // at rest. Whatever state colour the pill is carrying keeps working.
                        className="cursor-pointer rounded-md transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
                      >
                        <MatchingBadge status={matching} />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-[18rem]">
                      <div className="font-medium">
                        {t(`documents.detail.abgleichTip.${matching}`)}
                      </div>
                      <div className="mt-1 text-sm opacity-80">
                        {t("documents.detail.abgleichTip.oeffnen")}
                      </div>
                    </TooltipContent>
                  </Tooltip>
                )}
                {lexofficeDocumentSyncOn && doc.accounting_external_id && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <a
                        href={lexwareVoucherUrl(doc.accounting_external_id)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand transition hover:brightness-95"
                      >
                        {t("documents.detail.lexoffice.sent")}
                        <ExternalLink className="size-3" />
                      </a>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-[18rem]">
                      {t("documents.detail.lexoffice.openInLexware")}
                    </TooltipContent>
                  </Tooltip>
                )}
                {filingSuccessQ.data?.web_url && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <a
                        href={filingSuccessQ.data.web_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand transition hover:brightness-95"
                      >
                        {t("documents.detail.filingFailure.filed")}
                        <ExternalLink className="size-3" />
                      </a>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-[18rem]">
                      {t("documents.detail.filingFailure.openInSharePoint")}
                    </TooltipContent>
                  </Tooltip>
                )}
                {lexofficeDocumentSyncOn &&
                  doc.accounting_external_id &&
                  !!doc.lexoffice_open_amount &&
                  doc.lexoffice_open_amount > 0 && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700">
                          {t("documents.detail.lexoffice.partlyPaid", {
                            amount: formatEUR(doc.lexoffice_open_amount),
                          })}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-[18rem]">
                        {t("documents.detail.lexoffice.partlyPaidHint")}
                      </TooltipContent>
                    </Tooltip>
                  )}
              </div>
            </div>

            {/* No top margin: the row bottom-aligns this column (see above), so where it starts
                is decided by how tall it is, and a margin here would only push the whole stack
                down again. One row, so it lands on the left column's chips line no matter what
                else is in here, and nothing above it ever moves. */}
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              {/* AI confidence, stated in full rather than as a bare percentage tucked behind the
                  review chip. It used to ride the left-hand meta row as "96 %" with the words only
                  reachable by hovering, which made it the one number on the header nobody could
                  read without already knowing what it measured -- and hover says nothing at all on
                  a touch screen. Naming it costs a few characters and removes the tooltip. Muted
                  and unbordered by band on purpose: it reports how well the extraction read, it is
                  not a verdict, and colouring it would make it argue with the review chip. */}
              {doc.confidence_score != null && (
                <ConfidencePill score={doc.confidence_score} withLabel />
              )}
              {daysOverdue != null && (
                <span className="inline-flex items-center gap-1 rounded-md bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
                  <AlertTriangle className="size-3.5 shrink-0" />
                  {overdueText}
                </span>
              )}
              {doc.due_date && (
                <span className="text-xs text-muted-foreground">
                  {t("documents.detail.faellig.am", { datum: formatDate(doc.due_date) })}
                </span>
              )}
            </div>
          </div>

          <Separator className="my-4" />

          {/* The lifecycle as one line, and the line is the control. Each step is a circle inside a
              circle: a step already passed is a ring with a filled centre, a step still ahead is a
              filled disc, and the ones this person may actually move the invoice to are the only
              ones that can be clicked. The separate workflow menu is gone -- it offered the same
              transitions a second time, in words that never said where the invoice would land. */}
          <div className="mt-1" data-focus="status">
            {asideTheChain ? (
              <div className="inline-flex items-center gap-2 rounded-md bg-muted px-3 py-1.5 text-base text-muted-foreground">
                <WorkflowBadge status={wf} />
                {t("documents.detail.stufen.abseits")}
              </div>
            ) : (
              // The connector belongs to the node it LEAVES, so each step is [dot][line] and the
              // last is [dot] alone. Centring a dot inside an equal slice instead -- the previous
              // attempt -- put the first dot a tenth of the way in and the last a tenth from the
              // end, so the line neither started nor finished on a node.
              <WorkflowLadder
                ariaLabel={t("documents.detail.stufenNav.aria")}
                theme={LADDER_THEME}
                disabled={updateDocument.isPending}
                LinkComponent={LadderLink}
                steps={WORKFLOW_STEPS.map((step, i): WorkflowLadderStep => {
                  const reached = currentStep >= 0 && i <= currentStep;
                  const current = i === currentStep;
                  const action = stepsActions.get(step) ?? null;
                  const stepLabel = t(`documents.workflow.${step}`);
                  // Super-admin mode: any step, forwards or backwards, through runCorrection's confirmation
                  // dialog. The step the invoice is already on is excluded -- correcting a status to itself
                  // does nothing but write an audit line saying so.
                  const correctionTarget =
                    (superAdminMode &&
                      !current &&
                      CORRECTABLE_STATUSES.includes(step as WorkflowStatus)) ||
                    stepBack.targets.includes(step)
                      ? (step as WorkflowStatus)
                      : null;
                  const blockReason = action || correctionTarget ? null : stepsBlockReason(i, step);
                  // The one blocked step whose event is produced on another screen. Not offered in super-admin
                  // mode: there the circle sets the status directly, and sending the one person who can do
                  // that off to another screen instead would be a downgrade.
                  const datevTarget =
                    !action && !correctionTarget && !reached && step === "handed_over"
                      ? "/datev-handover"
                      : null;
                  return {
                    id: step,
                    label: stepLabel,
                    reached: reached,
                    current: current,
                    // Every segment between where the invoice IS and the step it can be moved to is dotted,
                    // not just the first one: a manager approving out of review lands two nodes along.
                    onPath: nextActionStep != null && i >= currentStep && i < nextActionStep,
                    since: stepSince ?? undefined,
                    // The open query, marked on the step it is holding up. The bar could never say this, and
                    // it is the reason a reader had to open a tab to find out why the invoice had stopped.
                    // Aimed at the same tab the header's own query badge opens (see `wf === "query"`
                    // above): one control, one destination, whichever of the two a reader happens to click.
                    note:
                      current && wf === "query"
                        ? {
                            icon: MessageCircleQuestion,
                            label: t("documents.detail.rueckfrageOffen"),
                            onClick: () => jumpZu("freigabe", QUERY_ANCHOR),
                          }
                        : undefined,
                    interaction: action
                      ? {
                          kind: "action",
                          // Named per step, not "move to X" plus the action's own name underneath: those two
                          // lines said the same move twice in different words.
                          hint: t(`documents.detail.stufenNav.klick.${step}`, {
                            defaultValue: t("documents.detail.stufenNav.tooltip", {
                              step: stepLabel,
                            }),
                          }),
                          onSelect: () => onApprovalAction(action),
                        }
                      : correctionTarget
                        ? {
                            kind: "correction",
                            hint: t("documents.detail.stufenNav.korrektur"),
                            onSelect: () => setPendingCorrection(correctionTarget),
                          }
                        : datevTarget
                          ? {
                              kind: "link",
                              to: datevTarget,
                              linkLabel: t("documents.detail.stufenNav.datevLink"),
                              reason: blockReason ?? undefined,
                            }
                          : blockReason
                            ? { kind: "blocked", reason: blockReason }
                            : { kind: "plain" },
                  };
                })}
              />
            )}
            {/* Phone only: the name of the step the invoice is actually on. The seven labels above
                are hidden there, so without this the row is seven dots and no words. */}
            {!asideTheChain && currentStep >= 0 && (
              <div className="mt-3 text-center sm:hidden">
                <div className="text-base font-medium text-foreground">
                  {t(`documents.workflow.${WORKFLOW_STEPS[currentStep]}`)}
                </div>
                {stepSince && <div className="text-sm text-muted-foreground">{stepSince}</div>}
              </div>
            )}
          </div>

          <Separator className="my-4" />

          <HeaderNotes
            labels={{
              title: t("documents.detail.section.notizenNur"),
              add: t("documents.detail.notiz.add"),
              placeholder: t("documents.detail.notiz.placeholder"),
              cancel: t("documents.detail.notiz.abbrechen"),
              save: t("documents.detail.notiz.save"),
              empty: t("documents.detail.notiz.keine"),
              more: (count) => t("documents.detail.notiz.weitere", { count }),
            }}
            notes={headerNotes.map((v) => ({
              id: v.id,
              text: v.text ?? "",
              meta: `${v.actor ?? t("documents.detail.actorSystem")} · ${formatDateTime(v.created_at)}`,
            }))}
            totalCount={allNotes.length}
            loading={historyQ.isLoading}
            draft={note}
            onDraftChange={setNote}
            onSave={noteSave}
            saving={addNote.isPending}
            onMoreClick={() => jumpZu("verlauf", NOTES_ANCHOR)}
          />
        </div>
      </div>

      {/* Outgoing-invoice flag. Lives in ./AusgangFlag so the list screen and the other hub repos
          render the same thing from the same predicate. */}
      <OutgoingBanner doc={doc} className="mt-6" />

      {/* Lifecycle banners. Shown above everything because they change what the rest of the screen
          means: editing a receipt that is on its way back to the mailbox, or one that has been
          archived as wrongly ingested, is almost always a mistake. */}
      {doc.archived_at ? (
        <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-base text-amber-900">
          <div className="flex items-center gap-2 font-medium">
            <Archive className="size-4 shrink-0" />
            {t("documents.detail.banner.archiviert", {
              date: formatDateTime(doc.archived_at),
              by: doc.archived_by ?? "—",
            })}
          </div>
          {/* The warning note is the whole point of archiving rather than deleting: it says who has
              to deal with this receipt outside the system. */}
          <p className="mt-1">
            {doc.archive_note
              ? t("documents.detail.banner.archivHinweis", { note: doc.archive_note })
              : t("documents.detail.banner.archivOhneHinweis")}
          </p>
        </div>
      ) : null}

      {doc.not_relevant_at ? (
        <div className="mt-6 rounded-xl border border-sky-300 bg-sky-50 px-4 py-3 text-base text-sky-900">
          <div className="flex items-center gap-2 font-medium">
            <MailQuestion className="size-4 shrink-0" />
            {t("documents.detail.banner.nichtRelevant", {
              date: formatDateTime(doc.not_relevant_at),
              by: doc.not_relevant_by ?? "—",
            })}
          </div>
          {/* The mail move happens in the ingestion pipeline, so the honest report is "requested"
              until the pipeline stamps mailbox_reset_at. Claiming it is back in the inbox when it
              is not would send someone looking for an email that is still filed away. */}
          <p className="mt-1">
            {doc.mailbox_reset_at
              ? t("documents.detail.banner.postfachZurueck", {
                  date: formatDateTime(doc.mailbox_reset_at),
                })
              : t("documents.detail.banner.postfachOffen")}
          </p>
          {doc.not_relevant_note ? (
            <p className="mt-1">
              {t("documents.detail.banner.nichtRelevantGrund", { note: doc.not_relevant_note })}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* The original ratio, kept. Widening the source column was tried and taken back: at
          0.85fr the preview crowds the fields, and the pane's own viewport-relative height
          (PANE_H in document-preview) already fixed the real complaint -- an A4 page squeezed
          into a fixed 480px box. Immonetz runs this same ratio. */}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(320px,420px)_1fr]">
        {/* Linke Spalte — Original & Eingang & Workflow. min-w-0 on both grid children below:
            grid items default to min-width:auto, so without it a single unshrinkable descendant
            (long unwrapped text, etc.) forces the whole implicit mobile column — and both
            columns, since a single-column grid shares one track — wider than the viewport.
            Sticky on desktop: reading a field against the source document is this page's whole
            job, so the document shouldn't scroll out of view once you reach lower fields. Needs
            the parent's items-start above (sticky no-ops under a stretch-height grid item) and
            overflow-x-hidden alongside overflow-y-auto — setting only the y-axis leaves x to
            compute as auto, and one stray pixel of width produces a spurious horizontal
            scrollbar for the whole column. */}
        <div
          data-tour="invoice-detail-document"
          className="min-w-0 space-y-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:overflow-x-hidden lg:pr-1"
        >
          <div className="rounded-xl border border-border bg-card p-4">
            <DocumentPreview documentId={doc.id} doc={doc} />
            {/* Where this invoice came from when it was not a document of its own: a multi-receipt
                scan, whose complete original this is the way back to, or one attachment of a mail
                that carried several — which has no original scan to go back to. */}
            <SplitOriginNote sourceDocumentId={doc.source_document_id} pageRange={doc.page_range} />
          </div>
        </div>

        {/* Rechte Spalte */}
        <div data-tour="invoice-detail-fields" className="min-w-0 space-y-6">
          {/* Direct debit: information, not a warning. It still guards against paying twice, but
              nothing is wrong and nothing needs doing, so it carries the "i" and a calm colour
              rather than the amber triangle the "Braucht deine Eingabe" card uses. Saskia read the
              triangle as an error or a required action (17.09.2026); same rule as H13 in
              TriangleAlert only where the user must act. */}
          <div className="space-y-2">
            {directDebit && (
              <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/40 p-4 text-base text-foreground">
                <Info className="mt-0.5 size-5 shrink-0 text-brand" />
                <div>
                  <p className="font-medium">{t("documents.detail.lastschrift.bannerTitle")}</p>
                  <p className="mt-0.5 text-muted-foreground">
                    {t("documents.detail.lastschrift.bannerBody")}
                  </p>
                </div>
              </div>
            )}

            {lexofficeReadinessIssues.length > 0 && (
              <section className="rounded-xl border border-amber-300 bg-amber-50/60 p-5">
                <h2 className="flex items-center gap-1.5 text-base font-semibold text-amber-800">
                  <AlertTriangle className="size-4 shrink-0" />
                  {t("documents.detail.lexoffice.readiness.title")}
                </h2>
                <ul className="mt-4 list-disc space-y-2.5 pl-5 text-sm text-amber-800">
                  {lexofficeReadinessIssues.map((issue) => (
                    <li
                      key={issue.text}
                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1"
                    >
                      <span>{issue.text}</span>
                      {issue.onFix && (
                        <button
                          type="button"
                          onClick={issue.onFix}
                          className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-brand-dark underline-offset-4 hover:underline"
                        >
                          {t("documents.detail.review.beheben")}
                          <ArrowRight className="size-3" />
                        </button>
                      )}
                      {issue.linkTo && (
                        <Link
                          to={issue.linkTo}
                          className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-brand-dark underline-offset-4 hover:underline"
                        >
                          {t("documents.detail.review.beheben")}
                          <ArrowRight className="size-3" />
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <LexofficeDocumentSyncCard doc={doc} />

            <FilingFailureCard documentId={doc.id} />
          </div>

          <LinkedDocuments documentId={doc.id} />

          {/* Review box: the checks that did NOT pass, and nothing else. Lives in src/kit so
              the other hub repos render the same card from the same data. */}
          <div data-tour="invoice-detail-review">
            <ReviewCard
              lines={checkReasonsText}
              labels={{
                title: t("documents.detail.review.title"),
                checkCount: (count) => t("documents.detail.review.pruefungen", { count }),
                choose: t("documents.detail.review.waehlen"),
                fix: t("documents.detail.review.beheben"),
              }}
              anchorId={REVIEW_ANCHOR}
              open={reviewOpen}
              onOpenChange={setReviewOpen}
              flash={reviewFlash}
              onNavigate={jumpZu}
            />
          </div>

          {/* Why there is nothing to do, next to the controls that decide it, rather than inside
              the header card. Acting as is what changes this sentence, so the two belong on one
              row: the reason sits left, the pickers right, and on a narrow screen the reason wraps
              above them instead of being buried further up the page. */}
          {(actingAsControl || assignmentControl || noActionsText) && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <p className="min-w-0 flex-1 text-sm text-muted-foreground">{noActionsText}</p>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {actingAsControl}
                {assignmentControl}
              </div>
            </div>
          )}

          <Tabs value={activeTab} onValueChange={handleTabChange}>
            {/* Mobile: a real Select dropdown instead of the six-button row — picking a tab opens
                a proper floating menu instead of pushing the actual tab content down the screen
                with an inline-expanded list. Desktop has the room, so it keeps the plain
                always-visible row. Tabs.Root only needs `value`/`onValueChange` to switch content;
                this drives it directly, no TabsList/TabsTrigger involved on this branch. */}
            <div data-tour="invoice-detail-tabs">
              <div className="sm:hidden">
                <Select value={activeTab} onValueChange={handleTabChange}>
                  <SelectTrigger
                    data-tour="invoice-detail-tabs-select"
                    className="w-full bg-card font-medium text-foreground"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TAB_ITEMS.map(({ value, labelKey }) => (
                      <SelectItem key={value} value={value}>
                        {t(labelKey)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <TabsList className="hidden h-auto w-full flex-wrap justify-start gap-1 sm:flex">
                {TAB_ITEMS.map(({ value, labelKey }) => (
                  <TabsTrigger
                    key={value}
                    value={value}
                    data-tour={`invoice-detail-tab-${TAB_TOUR_ID[value]}`}
                    className="px-3 py-1.5 text-base"
                  >
                    {t(labelKey)}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            {/* Tab: Übersicht — Kerndaten (Rechnungsinformationen) + Zuordnung */}
            <TabsContent value="uebersicht" className="mt-4 space-y-6">
              {overviewShowsMatch && (
                <PaymentMatchingSection doc={doc} onOpenZahlung={() => setActiveTab("zahlung")} />
              )}
              <div id={CONFIRMATION_ANCHOR} className="scroll-mt-24">
                <ConfirmationCard
                  readOnly={!canBook}
                  document={confirmationCardDocument}
                  companies={companies}
                  properties={properties}
                  propertyCompanyLinks={propertyCompanyLinks}
                  documentTypeOptions={Array.from(
                    new Set(
                      [...(documentTypeFacetsQ.data?.documentTypes ?? []), doc.document_type]
                        .map((code) => documentTypeKey(code))
                        .filter((key): key is string => key !== null),
                    ),
                  ).map((key) => ({
                    value: key,
                    label: t(`documents.belegart.${key}`, {
                      defaultValue: documentTypeReadableFallback(key),
                    }),
                  }))}
                  noCompanyCode={COMPANY_WITHOUT}
                  requiredCompanyCode={
                    activePracticeTaskId === PRACTICE_INVOICE_TASK_ID ? demoCompanyCode : undefined
                  }
                  requiredPropertyCode={
                    activePracticeTaskId === PRACTICE_INVOICE_TASK_ID ? demoPropertyCode : undefined
                  }
                  onConfirm={handleConfirmationCardConfirm}
                  labels={confirmationCardLabels}
                />
              </div>
              <FrontChecklist
                gates={frontChecklistGates}
                document={frontChecklistDocument}
                history={historyQ.data ?? []}
                readOnly={!canBook}
                lastAllChecked={lastAllChecked}
                smallAmount={!!doc.is_small_amount}
                onTick={writeFrontChecklistHistoryEntry}
                onAllChecked={writeFrontChecklistHistoryEntry}
                labels={frontChecklistLabels}
              />
              {categoryOpen && (
                <section className="rounded-xl border border-amber-300 bg-amber-50/60 p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="flex items-center gap-1.5 text-base font-semibold uppercase tracking-wide text-amber-900">
                      <AlertTriangle className="size-4 shrink-0" />
                      {t("documents.detail.eingabe.titel")}
                    </h2>
                    <span className="text-sm text-amber-900/80">
                      {t("documents.detail.eingabe.offen", { count: 1 })}
                    </span>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1">
                      <span className="text-sm text-amber-900/80">
                        {t("documents.detail.field.kategorie")}
                      </span>
                      <div className="flex items-start gap-1.5">
                        <Combobox
                          className="flex-1"
                          ariaLabel={t("documents.detail.field.kategorie")}
                          value=""
                          onValueChange={(v) => {
                            if (v === NO_CHOICE) {
                              assignmentAlsDone("category_id");
                              return;
                            }
                            const target = categories.find((k) => k.id === v);
                            if (target) categoryLink(target);
                          }}
                          placeholder={t("documents.detail.eingabe.kategorieWaehlen")}
                          options={[
                            { value: NO_CHOICE, label: t("documents.detail.eingabe.keineWahl") },
                            ...categoryOptions,
                          ]}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          title={t("categories.new.button")}
                          aria-label={t("categories.new.button")}
                          onClick={() => setQuickCreateReviewCategoryOpen(true)}
                        >
                          <Plus className="size-4" />
                        </Button>
                        <NewCategoryDialog
                          categories={categories}
                          open={quickCreateReviewCategoryOpen}
                          onOpenChange={setQuickCreateReviewCategoryOpen}
                          onCreated={categoryLink}
                        />
                      </div>
                      <p className="text-sm text-amber-900/80">
                        {t("documents.detail.eingabe.kategorieFolge")}
                      </p>
                    </div>
                  </div>
                </section>
              )}
              {/* Amounts and invoice data share a row: see ./SideBySide for why. */}
              <SideBySide>
                {/* 1. Rechnungsinformationen */}
                <Section
                  title={t("documents.detail.section.betraege")}
                  anchorId={AMOUNTS_ANCHOR}
                  tourId="invoice-detail-amounts"
                  pointAtEdit={practiceGrossAmountNeedsFix}
                  editable
                  editDisabled={!canEdit("betraege")}
                  isEditing={isEdit("betraege")}
                  saving={cardSaving}
                  onEdit={() => startEdit("betraege")}
                  onCancel={cancel}
                  onSave={save}
                >
                  {/* Net, VAT and gross as the ARITHMETIC they are, not four peer cells.
                      Four equal boxes hid the one calculation a bookkeeper opens this screen to
                      check: that net plus VAT makes the gross printed on the document. Right-aligned
                      tabular figures with a rule above the total read the way an invoice does.
                      Currency disappears into the symbol -- it was a labelled slot saying "EUR". */}
                  <dl className="w-full space-y-2 text-base">
                    <div className="flex items-baseline justify-between gap-4">
                      <dt className="text-muted-foreground">
                        {t("documents.detail.field.betragNetto")}
                      </dt>
                      <dd className="tabular-nums text-foreground">
                        {isEdit("betraege") ? (
                          <div className="flex max-w-[14rem] flex-col items-end gap-1 text-right">
                            <AmountInput
                              kind="money"
                              hideProblem
                              value={form.amount_net}
                              onValueChange={(next) => set("amount_net", next)}
                              aria-invalid={!!numberErrors.amount_net}
                              className="h-8 w-36 text-right"
                            />
                            <FieldErrorText text={numberErrors.amount_net} />
                          </div>
                        ) : (
                          formatMoney(doc.amount_net, doc.currency)
                        )}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-4">
                      <dt className="flex items-center gap-1.5 text-muted-foreground">
                        {doc.vat_rate != null
                          ? t("documents.detail.ustSatzKurz", {
                              rate: formatDecimalInput(doc.vat_rate, 2),
                            })
                          : t("documents.detail.field.ustBetrag")}
                        <SourceBadge source={doc.vat_source} hasValue={doc.vat_rate != null} />
                      </dt>
                      <dd className="tabular-nums text-foreground">
                        {isEdit("betraege") ? (
                          <div className="flex max-w-[14rem] flex-col items-end gap-1 text-right">
                            <AmountInput
                              kind="money"
                              hideProblem
                              value={form.vat_amount}
                              onValueChange={(next) => set("vat_amount", next)}
                              aria-invalid={!!numberErrors.vat_amount}
                              className="h-8 w-36 text-right"
                            />
                            <FieldErrorText text={numberErrors.vat_amount} />
                          </div>
                        ) : (
                          formatMoney(doc.vat_amount, doc.currency)
                        )}
                      </dd>
                    </div>
                    {/* The rule, drawn where an invoice draws it. */}
                    <div
                      className={cn(
                        "flex items-baseline justify-between gap-4 border-t border-border pt-2",
                        practiceGrossAmountNeedsFix &&
                          "-mx-2 rounded-md border-t-0 bg-amber-50 px-2 py-1 ring-2 ring-amber-400 ring-offset-2",
                      )}
                    >
                      <dt className="font-medium text-foreground">
                        {t("documents.detail.field.betragBrutto")}
                      </dt>
                      <dd className="text-lg font-semibold tabular-nums text-foreground">
                        {isEdit("betraege") ? (
                          <div className="flex max-w-[14rem] flex-col items-end gap-1 text-right">
                            <AmountInput
                              kind="money"
                              hideProblem
                              value={form.amount_gross}
                              onValueChange={(next) => set("amount_gross", next)}
                              aria-invalid={!!numberErrors.amount_gross}
                              className="h-8 w-36 text-right"
                            />
                            <FieldErrorText text={numberErrors.amount_gross} />
                          </div>
                        ) : (
                          formatMoney(doc.amount_gross, doc.currency)
                        )}
                      </dd>
                    </div>
                    {isEdit("betraege") && (
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="text-muted-foreground">
                          {t("documents.detail.field.ustSatz")}
                        </dt>
                        <dd className="flex max-w-[14rem] flex-col items-end gap-1 text-right">
                          <AmountInput
                            kind="percent"
                            hideProblem
                            value={form.vat_rate}
                            onValueChange={(next) => set("vat_rate", next)}
                            aria-invalid={!!numberErrors.vat_rate}
                            className="h-8 w-36 text-right"
                          />
                          <FieldErrorText text={numberErrors.vat_rate} />
                        </dd>
                      </div>
                    )}
                  </dl>

                  {earlyPaymentDiscount &&
                    earlyPaymentDiscount.state !== "lapsed" &&
                    earlyPaymentDiscount.saving != null && (
                      <p
                        className={cn(
                          "ml-auto mt-2 w-full max-w-sm text-right text-sm",
                          earlyPaymentDiscount.state === "closing"
                            ? "font-medium text-emerald-700"
                            : "text-muted-foreground",
                        )}
                      >
                        {t("documents.detail.betraege.earlyPaymentDiscount", {
                          amount: formatEUR(earlyPaymentDiscount.saving),
                          percent: earlyPaymentDiscount.percent ?? 0,
                          date: formatDate(earlyPaymentDiscount.deadline),
                        })}
                      </p>
                    )}

                  {/* Deductibility as a sentence plus the one action that follows from it, rather
                      than four labelled cells most invoices never need. */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                    {doc.vat_deductible_pct != null ? (
                      <span className="text-sm text-muted-foreground">
                        {t("documents.detail.betraege.abzugsfaehig", {
                          percent: formatDecimalInput(doc.vat_deductible_pct, 2),
                        })}
                      </span>
                    ) : (
                      <span />
                    )}
                    {canCreateRule &&
                    !isEdit("betraege") &&
                    doc.vat_rate != null &&
                    !rulesQ.data?.vat_rate ? (
                      <NewRuleDialog
                        fixedTarget="vat_rate"
                        defaultVatRate={doc.vat_rate}
                        defaultVatTreatment={
                          doc.vat_treatment && VAT_TREATMENTS.includes(doc.vat_treatment)
                            ? doc.vat_treatment
                            : null
                        }
                        defaultVatDeductiblePct={doc.vat_deductible_pct}
                        defaultVatSpecialCase={doc.vat_special_case}
                        trigger={
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 gap-1.5 rounded-full border-transparent bg-amber-100 text-sm text-amber-800 shadow-none hover:bg-amber-200 hover:text-amber-900"
                          >
                            <Wand2 className="size-3" />
                            {t("documents.detail.regel.alsRegelUst", {
                              rate: formatDecimalInput(doc.vat_rate, 2),
                            })}
                          </Button>
                        }
                      />
                    ) : null}
                  </div>

                  {doc.vat_conflict_at ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                      <span className="flex items-center gap-1.5">
                        <TriangleAlert className="size-3.5 shrink-0" />
                        {doc.vat_conflict_note ?? t("documents.detail.field.ustKonflikt")}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-6 gap-1 border-amber-300 px-2 text-sm text-amber-800 hover:bg-amber-100"
                        disabled={updateDocument.isPending}
                        onClick={() =>
                          updateDocument.mutate({
                            changes: { vat_conflict_at: null, vat_conflict_note: null },
                          })
                        }
                      >
                        {t("documents.detail.field.ustKonfliktVerstanden")}
                      </Button>
                    </div>
                  ) : null}

                  {/* The gate checklist that used to sit here is gone. It printed all eight checks,
                      passing ones included, in a grid nobody read on the seven receipts out of eight
                      where everything passed. What FAILED is the only part worth a reader's time, and
                      the review box above already lists exactly that, in sentences rather than
                      green ticks. */}
                </Section>

                {/* Rechnungsdaten, and only the three fields anyone opens this screen to check:
                    number, invoice date, due date. The order number and the three service dates
                    moved to their own card on the Details tab, where a field that is looked at
                    occasionally belongs. Six fields here pushed those three into a second row. */}
                <Section
                  title={t("documents.detail.section.rechnungsdaten")}
                  anchorId={INVOICEDATA_ANCHOR}
                  editable
                  editDisabled={!canEdit("rechnungsdaten")}
                  isEditing={isEdit("rechnungsdaten")}
                  saving={cardSaving}
                  onEdit={() => startEdit("rechnungsdaten")}
                  onCancel={cancel}
                  onSave={save}
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      edit={isEdit("rechnungsdaten")}
                      label={t("documents.detail.field.rechnungsnummer")}
                      confidence={confidence.invoiceNumber}
                      copy
                      value={doc.invoice_number}
                      formValue={form.invoice_number}
                      onChange={(v) => set("invoice_number", v)}
                      error={requiredErrors.invoice_number}
                    />
                    <Field
                      edit={isEdit("rechnungsdaten")}
                      label={t("documents.detail.field.rechnungsdatum")}
                      type="date"
                      confidence={confidence.beleg_datum}
                      value={formatDate(doc.document_date)}
                      formValue={form.document_date}
                      onChange={(v) => set("document_date", v)}
                    />
                    <Field
                      edit={isEdit("rechnungsdaten")}
                      label={t("documents.detail.field.faelligkeit")}
                      type="date"
                      value={formatDate(doc.due_date)}
                      formValue={form.due_date}
                      onChange={(v) => set("due_date", v)}
                      min={form.document_date}
                      error={dateErrors.due_date}
                    />
                    {/* WHEN the service was delivered, shown only when the invoice says. It used to
                        hang under the invoice date in the list, where a full date range set the
                        width of the column; here it has room. Read-only on purpose: the three
                        underlying dates are edited in one place, the Leistung & Auftrag card on the
                        Details tab, and a second edit site for the same columns is how they drift. */}
                    {servicePeriod && (
                      <ReadField
                        label={t("documents.detail.field.leistungszeitraum")}
                        value={servicePeriod}
                      />
                    )}
                  </div>
                </Section>
              </SideBySide>

              {/* 2. Zuordnung */}
              <Section
                title={t("documents.detail.section.beteiligte")}
                anchorId={PARTICIPANTS_ANCHOR}
                tourId="invoice-assignment"
                editable
                editDisabled={!canEdit("booking")}
                isEditing={isEdit("booking")}
                saving={cardSaving}
                onEdit={() => startEdit("booking")}
                onCancel={cancel}
                onSave={save}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    edit={isEdit("booking")}
                    label={t("documents.detail.field.rechnungssteller")}
                    confidence={confidence.invoiceIssuer}
                    value={doc.issuer}
                    formValue={form.issuer}
                    onChange={(v) => set("issuer", v)}
                    error={requiredErrors.issuer}
                  />
                  {!needsConfirmation && (
                    <>
                      <div className="space-y-1">
                        <ReadField
                          label={t("documents.detail.field.gesellschaft")}
                          confidence={confidence.gesellschaft_code}
                          source={doc.company_assignment_source}
                          value={company ? `${company.code} · ${company.name}` : doc.company_code}
                          sub={
                            company ? (
                              company.overhead_cost_centre != null ? (
                                t("documents.detail.field.gemeinkostenNummer", {
                                  nr: company.overhead_cost_centre,
                                })
                              ) : (
                                <>
                                  {t("documents.detail.field.gemeinkostenNummerFehlt")}
                                  <Link
                                    to="/companies/$id"
                                    params={{ id: company.id }}
                                    className="ml-1 text-brand underline-offset-4 hover:underline"
                                  >
                                    {t("documents.detail.field.kostenstelleBeiGesellschaft")}
                                  </Link>
                                </>
                              )
                            ) : undefined
                          }
                          badge={
                            <SourceBadge
                              source={doc.company_assignment_source}
                              hasValue={!!doc.company_code}
                            />
                          }
                        />
                        {!doc.company_code ? (
                          <p className="text-sm text-muted-foreground">
                            {t("documents.detail.field.ohneGesellschaftHinweis")}
                          </p>
                        ) : null}
                      </div>
                      {assignsProperties && (
                        <div className="space-y-1">
                          <ReadField
                            label={t("documents.detail.field.objekt")}
                            confidence={confidence.objekt_code}
                            source={doc.property_assignment_source}
                            leerAls={propertyDecided ? <NoChoiceValue /> : undefined}
                            value={
                              doc.is_overhead
                                ? t("documents.detail.field.gemeinkosten")
                                : property
                                  ? `${property.code}${property.name ? ` · ${property.name}` : ""}`
                                  : propertyUnknown
                                    ? `${doc.property_code} (${t("documents.detail.field.objektUnbekanntKurz")})`
                                    : doc.property_code
                            }
                            sub={
                              costCentre ? (
                                <CostCentreHint
                                  costCentre={costCentre}
                                  propertyCode={property?.code ?? null}
                                />
                              ) : undefined
                            }
                            badge={
                              <SourceBadge
                                source={doc.property_assignment_source}
                                hasValue={!!doc.property_code}
                              />
                            }
                          />
                          {propertyUnknown ? (
                            <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-2 py-1.5 text-sm text-amber-700">
                              <span className="flex items-center gap-1">
                                <TriangleAlert className="size-3 shrink-0" />
                                {t("documents.detail.field.objektUnbekannt")}
                              </span>
                              <Button
                                asChild
                                size="sm"
                                variant="outline"
                                className="h-6 gap-1 border-amber-300 px-2 text-sm text-amber-800 hover:bg-amber-100"
                              >
                                <Link
                                  to="/properties"
                                  search={{ new: doc.property_code ?? undefined }}
                                >
                                  <Plus className="size-3" />{" "}
                                  {t("documents.detail.field.objektAnlegen")}
                                </Link>
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      )}
                    </>
                  )}
                  {/* ONE category, picked from the real BWA taxonomy (bwa_categories, migration
                      0030) — not free text. cost_category still exists in the schema as a legacy
                      mirror the rule engine also writes, but it is derived automatically
                      (speichern() above) and never shown or edited here directly anymore. */}
                  <BusinessLineField
                    isEditing={isEdit("booking")}
                    value={form.business_line_id}
                    onChange={(id) => set("business_line_id", id)}
                  />
                  <div className="space-y-1">
                    {isEdit("booking") ? (
                      <>
                        <span className="text-sm text-muted-foreground">
                          {t("documents.detail.field.kategorie")}
                        </span>
                        <div className="flex items-start gap-1.5">
                          <Combobox
                            className="flex-1"
                            value={form.category_id || "__none"}
                            onValueChange={(v) => set("category_id", v === "__none" ? "" : v)}
                            options={[
                              { value: "__none", label: t("documents.detail.field.ohne") },
                              ...categoryOptions,
                            ]}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            title={t("categories.new.button")}
                            aria-label={t("categories.new.button")}
                            onClick={() => setQuickCreateBookingCategoryOpen(true)}
                          >
                            <Plus className="size-4" />
                          </Button>
                          <NewCategoryDialog
                            categories={categories}
                            open={quickCreateBookingCategoryOpen}
                            onOpenChange={setQuickCreateBookingCategoryOpen}
                            onCreated={(created) => set("category_id", created.id)}
                          />
                        </div>
                      </>
                    ) : (
                      <ReadField
                        label={t("documents.detail.field.kategorie")}
                        leerAls={
                          doc.cost_category_source === "human" ? <NoChoiceValue /> : undefined
                        }
                        // Falls back to the free-text value rather than an em dash: there IS a
                        // category here, it is simply not linked to the taxonomy yet.
                        value={
                          category
                            ? categoryLabel(category)
                            : freeTextCategory
                              ? `${freeTextCategory} ${t("documents.detail.field.nurFreitext")}`
                              : null
                        }
                        badge={
                          <SourceBadge
                            source={doc.cost_category_source}
                            hasValue={!!doc.category_id}
                          />
                        }
                      />
                    )}
                    {!isEdit("booking") && !doc.category_id ? (
                      freeTextCategory ? (
                        // There IS a category on this receipt, it is just the free-text one the
                        // pipeline wrote and never linked to the taxonomy. Showing it beats
                        // showing "—": it is what the rule engine matched on, and hiding it made
                        // the screen disagree with the rule preview.
                        <div className="space-y-1">
                          <p className="text-sm text-muted-foreground">
                            <Trans
                              i18nKey="documents.detail.field.freitextHinweis"
                              components={{ bold: <strong className="font-semibold" /> }}
                            />
                          </p>
                          {matchingCategory ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="mt-1 rounded-full border-transparent bg-amber-100 text-amber-800 shadow-none hover:bg-amber-200 hover:text-amber-900"
                              disabled={updateDocument.isPending}
                              onClick={() => categoryLink(matchingCategory)}
                            >
                              <span>
                                <Trans
                                  i18nKey="documents.detail.field.verknuepfen"
                                  values={{ name: categoryLabel(matchingCategory) }}
                                  components={{ bold: <strong className="font-semibold" /> }}
                                />
                              </span>
                            </Button>
                          ) : null}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          {t("documents.detail.field.ohneKategorieHinweis")}
                        </p>
                      )
                    ) : null}
                    {/* Teach the correction back, so the next receipt from this supplier lands
                        right on its own. Only offered once a category is actually set and no rule
                        already covers it, otherwise the button either has nothing to store or
                        would collide with an existing rule. Supplier (+ payment reference, when
                        this receipt has one) is the suggested scope — both adjustable in the
                        dialog, with the same retroactive preview as the rules screen
                        (Briefing Screen 4: "this would change N receipts"). */}
                    {canCreateRule &&
                    !isEdit("booking") &&
                    doc.category_id &&
                    doc.supplier_id &&
                    !rulesQ.data?.cost_category ? (
                      <NewRuleDialog
                        fixedTarget="cost_category"
                        defaultSupplierId={doc.supplier_id}
                        defaultReferencePattern={doc.payment_reference ?? undefined}
                        defaultCategoryId={doc.category_id ?? undefined}
                        trigger={
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 gap-1.5 rounded-full border-transparent bg-amber-100 text-sm text-amber-800 shadow-none hover:bg-amber-200 hover:text-amber-900"
                          >
                            <Wand2 className="size-3" />
                            {t("documents.detail.regel.alsRegel")}
                          </Button>
                        }
                      />
                    ) : null}
                    {!isEdit("booking") && rulesQ.data?.cost_category ? (
                      <RuleHint
                        documentId={doc.id}
                        target="cost_category"
                        humanOverride={doc.cost_category_source === "human"}
                      />
                    ) : null}
                  </div>
                </div>
              </Section>
            </TabsContent>

            {/* Tab: Freigabe — approval flow (progress display + gated actions) + assignee.
                Payment & reconciliation moved to its own tab below. */}
            <TabsContent value="freigabe" className="mt-4 space-y-6">
              {/* Only when it has something to say. Every child of this card is conditional, and
                  with the two pickers and the correction dropdown gone there is no longer any
                  unconditional content holding it up -- so on an invoice with no responsible
                  approver and no payment handoff it rendered as a bordered box with a heading and
                  nothing under it. A card that can be empty has to be able to not exist. */}
              {(responsibleApproverInactive || isOverdue) && !!responsibleApprover && (
                <Section title={t("documents.detail.section.freigabe")}>
                  {responsibleApproverInactive && responsibleApprover && (
                    <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                      <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                      <span>
                        {t("documents.detail.workflow.verantwortlicherInaktiv", {
                          name: responsibleApprover.name ?? "",
                        })}
                      </span>
                    </div>
                  )}

                  {isOverdue && responsibleApprover && (
                    <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                      <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                      <span>
                        {t("documents.detail.workflow.overdue", {
                          name: responsibleApprover.name ?? "",
                          days: Math.floor(daysSinceLastMove),
                        })}
                        {responsibleApprover.deputy_user_id && (
                          <>
                            {" "}
                            {t("documents.detail.workflow.overdueDeputy", {
                              name: peopleName(responsibleApprover.deputy_user_id) ?? "",
                            })}
                          </>
                        )}
                      </span>
                    </div>
                  )}
                </Section>
              )}

              {/* Rückfragen get their own section, separate from the other approval actions —
                  each shows who raised it (actor email) and who it's addressed to. The card is
                  ALWAYS here, empty or not: this tab is where you come to check whether anybody
                  has raised a query, and a heading that only exists once one has been raised
                  cannot answer that question -- "no queries" and "the queries live somewhere I
                  have not found" look identical when both show nothing. The card costs one
                  border; being unable to trust the absence costs a hunt through the tab. */}
              {/* ONE CARD for the whole workflow history. It was two -- "Freigabe-Verlauf" listing
                  who did what, and "Dauer je Stufe" listing how long each leg took -- describing
                  the same events from two angles, in two vocabularies, running in two directions,
                  with no way to line a row in one up against a row in the other. Every fact both
                  carried belongs to a single move, so it is a single row. */}
              <Section title={t("documents.detail.section.freigabeVerlauf")}>
                {historyQ.isLoading ? (
                  <Skeleton className="h-16 w-full" />
                ) : (
                  <WorkflowHistoryList
                    rows={workflowHistory}
                    receivedAm={doc.created_at}
                    emptyText={t("documents.detail.workflow.verlaufEmpty")}
                    t={t}
                  />
                )}
              </Section>
            </TabsContent>

            <Dialog
              open={!!pendingAction}
              onOpenChange={(open) => {
                if (!open) {
                  setPendingAction(null);
                  setActionComment("");
                }
              }}
            >
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>
                    {pendingAction && t(`documents.workflow.actions.${pendingAction.id}`)}
                  </DialogTitle>
                  <DialogDescription>
                    {t("documents.detail.workflow.commentRequired")}
                  </DialogDescription>
                </DialogHeader>
                <Textarea
                  value={actionComment}
                  onChange={(e) => setActionComment(e.target.value)}
                  rows={3}
                  autoFocus
                />
                <DialogFooter>
                  <Button variant="outline" onClick={() => setPendingAction(null)}>
                    {t("documents.detail.workflow.abbrechen")}
                  </Button>
                  <Button
                    disabled={!actionComment.trim() || updateDocument.isPending}
                    onClick={() => pendingAction && runApprovalAction(pendingAction, actionComment)}
                  >
                    {t("documents.detail.workflow.bestaetigen")}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <AlertDialog
              open={!!pendingFinalApprove}
              onOpenChange={(open) => !open && setPendingFinalApprove(null)}
            >
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    {t("documents.detail.workflow.finalApproveLexwareTitle")}
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    {t("documents.detail.workflow.finalApproveLexwareDesc")}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t("documents.detail.workflow.abbrechen")}</AlertDialogCancel>
                  <AlertDialogAction
                    disabled={updateDocument.isPending}
                    onClick={() => {
                      if (pendingFinalApprove) runApprovalAction(pendingFinalApprove, "");
                      setPendingFinalApprove(null);
                    }}
                  >
                    <Send className="size-4" />
                    {t("documents.detail.workflow.bestaetigen")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            <AlertDialog
              open={!!pendingCorrection}
              onOpenChange={(open) => {
                if (!open) {
                  setPendingCorrection(null);
                  setCorrectionReason("");
                }
              }}
            >
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    {t("documents.detail.workflow.korrektur.title")}
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    {pendingCorrection &&
                      t("documents.detail.workflow.korrektur.desc", {
                        fromDate: t(`documents.workflow.${wf}`),
                        nach: t(`documents.workflow.${pendingCorrection}`),
                      })}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                {stepBack.requiresReason && (
                  <div className="space-y-1.5">
                    <Label htmlFor="korrektur-grund">
                      {t("documents.detail.workflow.korrektur.grundLabel")}
                    </Label>
                    <Textarea
                      id="korrektur-grund"
                      value={correctionReason}
                      onChange={(e) => setCorrectionReason(e.target.value)}
                      placeholder={t("documents.detail.workflow.korrektur.grundPlatzhalter")}
                      rows={3}
                    />
                  </div>
                )}
                {correctionTriggersPayment && (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                    {t("documents.detail.workflow.korrektur.loestZahlung", {
                      count: confirmedMatches.length,
                    })}
                  </div>
                )}
                {correctionTriggersPayment && !canSelfPay && (
                  <p className="mt-2 text-sm text-warning">{noPaymentRightCorrection}</p>
                )}
                <AlertDialogFooter>
                  <AlertDialogCancel>{t("documents.detail.workflow.abbrechen")}</AlertDialogCancel>
                  <AlertDialogAction
                    disabled={
                      (stepBack.requiresReason && correctionReason.trim() === "") ||
                      (correctionTriggersPayment && !canSelfPay)
                    }
                    onClick={() =>
                      pendingCorrection &&
                      runCorrection(pendingCorrection, correctionReason.trim() || null)
                    }
                  >
                    {t("documents.detail.workflow.bestaetigen")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            {/* Tab: Zahlung & Abgleich — manual paid status + BANKSapi reconciliation */}
            <TabsContent value="zahlung" className="mt-4 space-y-6">
              <div data-tour="invoice-detail-payment-status">
                <Section
                  title={t("documents.detail.section.zahlungsstatus")}
                  editable
                  editDisabled={!canEdit("zahlungsstatus")}
                  isEditing={isEdit("zahlungsstatus")}
                  saving={cardSaving}
                  onEdit={() => startEdit("zahlungsstatus")}
                  onCancel={cancel}
                  onSave={save}
                >
                  {/* The three payment axes -- paid, reconciled, handed to DATEV. This used to be a
                    card standing above the tabs, on every tab, saying the same thing the header
                    already says with its Abgleich badge. It belongs where the payment is actually
                    worked on, next to the controls that change it. */}
                  <ul className="mb-3 space-y-1 text-base text-muted-foreground">
                    {paymentReasonIds.map((g) => (
                      <li key={g} className="flex items-start gap-2">
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-muted-foreground/50" />
                        {t(`documents.detail.zahlung.grund.${g}`)}
                      </li>
                    ))}
                  </ul>
                  {/* Also editable from Details -> Weitere Angaben, but a payment-focused person
                    looks for the payment method here, on the payment tab, not buried in a generic
                    catch-all section. */}
                  <div className="mb-3 max-w-xs">
                    <Field
                      edit={isEdit("zahlungsstatus")}
                      label={t("documents.detail.field.zahlungsart")}
                      value={doc.payment_method}
                      formValue={form.payment_method}
                      onChange={(v) => set("payment_method", v)}
                    />
                  </div>
                  <div className="rounded-lg bg-muted/40 px-3 py-2">
                    <div className="flex items-center justify-between">
                      <span className="text-base text-muted-foreground">
                        {t(
                          `documents.detail.workflow.bezahltStatus.${doc.paid_source ?? "manual"}.title`,
                          { defaultValue: t("documents.detail.workflow.bezahltManuell") },
                        )}
                      </span>
                      <div className="flex items-center gap-2">
                        {doc.paid_at && (
                          <span className="text-sm text-muted-foreground">
                            {formatDateTime(doc.paid_at)}
                          </span>
                        )}
                        {/* Confirmed, not applied on the flip: a manual paid mark is the one
                          payment state the bank reconciliation will never correct on its own
                          (updateBeleg writes paid_source: "manual", which migration 0024's trigger
                          deliberately leaves alone), so a mis-click here quietly makes an unpaid
                          invoice look settled. */}
                        {/* ONLY UNTIL IT IS PAID. Turning this back off used to walk the workflow
                          from "Bezahlt" to "In Prüfung" as a side effect of a switch, with nothing
                          asked and nothing recorded beyond a status line. Undoing a payment is a
                          decision that has to say why and that releases the bank transactions
                          linked to the invoice, so it now lives on the workflow bar, where it is
                          confirmed, explained and written into the history. */}
                        {!doc.paid_at &&
                          ((
                            !canAlsPerson(PERMISSIONS.paymentsWrite)
                              ? t("documents.detail.zahlung.keineZahlBerechtigung")
                              : null
                          ) ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                {/* A disabled control does not reliably fire hover events, so the
                                  reason needs a focusable host. Same wrapper as "Jetzt bezahlen". */}
                                <span tabIndex={0} className="inline-block">
                                  <Switch
                                    checked={false}
                                    disabled
                                    className="pointer-events-none"
                                  />
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>
                                {!canAlsPerson(PERMISSIONS.paymentsWrite)
                                  ? t("documents.detail.zahlung.keineZahlBerechtigung")
                                  : null}
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            <Switch checked={false} onCheckedChange={(c) => setPaidDialog(c)} />
                          ))}
                      </div>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {t(
                        `documents.detail.workflow.bezahltStatus.${doc.paid_source ?? "manual"}.hint`,
                        { defaultValue: t("documents.detail.workflow.bezahltManuellHint") },
                      )}
                    </p>
                  </div>
                  {!paymentsOn && !doc.paid_at && lexofficeDocumentSyncOn && (
                    <p className="mt-2 text-sm text-muted-foreground">
                      {t("documents.detail.paymentStatus.paidByLexware")}
                    </p>
                  )}
                </Section>
              </div>

              {/* Sibling of the switch, controlled: what is being confirmed depends on the
                  direction, so both texts live in one dialog keyed on `bezahltDialog`. */}
              <AlertDialog
                open={paidDialog !== null}
                onOpenChange={(o) => !o && setPaidDialog(null)}
              >
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      {paidDialog
                        ? t("documents.detail.zahlung.bezahltTitle")
                        : t("documents.detail.zahlung.bezahltZurueckTitle")}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      {paidDialog
                        ? t("documents.detail.zahlung.bezahltDesc")
                        : t("documents.detail.zahlung.bezahltZurueckDesc")}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={updateDocument.isPending}>
                      {t("documents.detail.action.abbrechen")}
                    </AlertDialogCancel>
                    <AlertDialogAction
                      disabled={updateDocument.isPending}
                      onClick={() => {
                        if (paidDialog !== null) setPaid(paidDialog);
                        setPaidDialog(null);
                      }}
                    >
                      {paidDialog
                        ? t("documents.detail.zahlung.bezahltConfirm")
                        : t("documents.detail.zahlung.bezahltZurueckConfirm")}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>

              {/* Where this invoice actually gets paid: the same accounts the Lieferant tab
                  lists, with the pay control under them. The transfer payload (IBAN, amount,
                  reference) is no longer restated here. It is what the pay dialog shows, right
                  before the money moves, assembled from the choices made in it. */}
              {!paymentsHandledExternally && doc.supplier_id && supplier && (
                <div id={TRANSFER_ANCHOR} className="scroll-mt-24">
                  <Section title={t("documents.detail.lieferant.ueberweisung")}>
                    {/* The account nobody has vouched for yet is called out HERE, where the
                        payment decision is made, rather than on the supplier's master data. */}
                    {currentAccount && !currentAccount.confirmed_at && (
                      <div
                        data-tour="invoice-detail-payment-warning"
                        className="mb-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900"
                      >
                        <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                        <span className="text-base">
                          {t("documents.detail.lieferant.konten.neuHinweis")}
                        </span>
                      </div>
                    )}
                    {/* onAdd deliberately undefined: adding a bank account is master data about
                        the supplier, so it belongs on the Supplier tab (and in the pay dialog,
                        where a new IBAN can be the one you are about to pay). This card is about
                        executing THIS payment, so it lists accounts and does not create them. */}
                    <PaymentAccounts
                      {...paymentAccountsPanel}
                      onAdd={undefined}
                      actions={
                        currentAccount ? (
                          <NowPaySection
                            doc={doc}
                            supplier={supplier}
                            suggestedAccount={currentAccount.id}
                            chipsFor={accountChips}
                          />
                        ) : null
                      }
                    />
                  </Section>
                </div>
              )}

              {!paymentsHandledExternally && (
                <div id={MATCHING_ANCHOR} className="scroll-mt-24">
                  <PaymentMatchingSection doc={doc} />
                </div>
              )}
            </TabsContent>

            {/* Tab: Details — everything else + all extracted data */}
            <TabsContent value="details" className="mt-4 space-y-6">
              {/* Order of this tab, deliberately: what was INVOICED first (the line items
                  and the tax breakdown, the two things with actual content), then this
                  invoice's remaining fields, then where the document came from, then the
                  raw extraction last. It used to open on four metadata cards with the two
                  tables buried in the middle, so the richest thing on the tab was the
                  thing you had to scroll past three cards to reach. */}

              {/* 4. Positionen */}
              {lineItems.length > 0 && (
                <Section title={t("documents.detail.section.positionen")}>
                  <div className="overflow-hidden rounded-lg border border-border">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/40">
                          <TableHead>{t("documents.detail.positionen.beschreibung")}</TableHead>
                          <TableHead className="text-right">
                            {t("documents.detail.positionen.menge")}
                          </TableHead>
                          <TableHead className="text-right">
                            {t("documents.detail.positionen.einzelpreis")}
                          </TableHead>
                          <TableHead className="text-right">
                            {t("documents.detail.positionen.ustProzent")}
                          </TableHead>
                          <TableHead className="text-right">
                            {t("documents.detail.positionen.betrag")}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lineItems.map((p, i) => (
                          <TableRow key={i}>
                            <TableCell className="text-base text-foreground">
                              {p.description ?? "—"}
                            </TableCell>
                            <TableCell className="text-right text-base tabular-nums">
                              {p.quantity ?? "—"}
                            </TableCell>
                            <TableCell className="text-right text-base tabular-nums">
                              {p.unitPrice != null ? formatEUR(p.unitPrice) : "—"}
                            </TableCell>
                            <TableCell className="text-right text-base tabular-nums">
                              {p.ust_satz != null ? `${p.ust_satz} %` : "—"}
                            </TableCell>
                            <TableCell className="text-right text-base font-medium tabular-nums">
                              {p.amount != null ? formatEUR(p.amount) : "—"}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </Section>
              )}

              {/* VAT deductibility, the VAT special case and the income-tax treatment. They lived
                  behind a "show all fields" toggle inside the Beträge card, which meant three
                  decisions with tax consequences were one click away from invisible, and the click
                  had to be repeated per person because the toggle remembered itself in
                  localStorage. Here they are simply present, on the tab for the fields somebody
                  opens when they are checking something specific. */}
              <Section
                title={t("documents.detail.section.steuerlicheBehandlung")}
                editable
                isEditing={isEdit("steuern")}
                saving={cardSaving}
                onEdit={() => startEdit("steuern")}
                onCancel={cancel}
                onSave={save}
              >
                {/* Deductibility (Briefing Screen 5, migration 0031): decides net vs. gross cost.
                    Defaults from the business line's VAT treatment, overridden by a rule, overridden
                    by a human — same triad and same "human beats a rule" stance as vat_rate above.
                    Editable as either a percentage or a fixed EUR amount — whichever is typed drives
                    the other; only the percentage is ever actually written (the amount is generated). */}
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field
                    edit={isEdit("steuern")}
                    label={t("documents.detail.field.abzugsfaehigkeit")}
                    type="number"
                    kind="percent"
                    value={
                      doc.vat_deductible_pct != null
                        ? `${formatDecimalInput(doc.vat_deductible_pct, 2)} %`
                        : "—"
                    }
                    formValue={form.vat_deductible_pct}
                    onChange={onDeductionPercentChange}
                    error={numberErrors.vat_deductible_pct}
                    badge={
                      <SourceBadge
                        source={doc.vat_deductibility_source}
                        hasValue={doc.vat_deductible_pct != null}
                      />
                    }
                  />
                  <Field
                    edit={isEdit("steuern") && liveVatAmount != null && liveVatAmount !== 0}
                    label={t("documents.detail.field.abzugsfaehigerBetrag")}
                    type="number"
                    value={
                      doc.vat_deductible_amount != null
                        ? formatEUR(doc.vat_deductible_amount)
                        : t("documents.detail.field.nichtBestimmt")
                    }
                    formValue={deductionAmountInput}
                    onChange={onDeductionAmountChange}
                    error={deductionAmountError}
                  />
                  <ReadField
                    label={t("documents.detail.field.nichtAbzugsfaehigerBetrag")}
                    value={
                      isEdit("steuern") &&
                      form.vat_deductible_pct.trim() !== "" &&
                      liveVatAmount != null &&
                      Number.isFinite(parsePercentText(form.vat_deductible_pct) ?? Number.NaN)
                        ? formatEUR(
                            Math.round(
                              (liveVatAmount -
                                (liveVatAmount *
                                  (parsePercentText(form.vat_deductible_pct) ?? Number.NaN)) /
                                  100) *
                                100,
                            ) / 100,
                          )
                        : doc.vat_nondeductible_amount != null
                          ? formatEUR(doc.vat_nondeductible_amount)
                          : t("documents.detail.field.nichtBestimmt")
                    }
                  />
                  {isEdit("steuern") ? (
                    <div className="space-y-1">
                      <span className="text-sm text-muted-foreground">
                        {t("documents.detail.field.sonderfall")}
                      </span>
                      <Combobox
                        value={form.vat_special_case || "__none"}
                        onValueChange={(v) => set("vat_special_case", v === "__none" ? "" : v)}
                        options={[
                          { value: "__none", label: t("documents.detail.field.ohne") },
                          ...VAT_SPECIAL_CASES.map((v) => ({
                            value: v,
                            label: t(`documents.detail.vatSonderfall.${v}`),
                          })),
                        ]}
                      />
                    </div>
                  ) : (
                    <ReadField
                      label={t("documents.detail.field.sonderfall")}
                      value={
                        doc.vat_special_case
                          ? t(`documents.detail.vatSonderfall.${doc.vat_special_case}`)
                          : null
                      }
                    />
                  )}
                </div>
                {/* Herstellungsaufwand vs. Erhaltungsaufwand (production vs. maintenance expense,
                    migration 0055) — an income-tax capitalization question, deliberately kept
                    separate from the VAT-deductibility grid above (it is not a VAT question and
                    does not affect vat_deductible_pct). Null/"ohne" = not applicable, the common
                    case. */}
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {isEdit("steuern") ? (
                    <div className="space-y-1">
                      <span className="text-sm text-muted-foreground">
                        {t("documents.detail.field.einkommensteuerBehandlung")}
                      </span>
                      <Combobox
                        value={form.income_tax_treatment || "__none"}
                        onValueChange={(v) => set("income_tax_treatment", v === "__none" ? "" : v)}
                        options={[
                          { value: "__none", label: t("documents.detail.field.ohne") },
                          ...INCOME_TAX_TREATMENTS.map((v) => ({
                            value: v,
                            label: t(`documents.detail.einkommensteuer.${v}`),
                          })),
                        ]}
                      />
                    </div>
                  ) : (
                    <ReadField
                      label={t("documents.detail.field.einkommensteuerBehandlung")}
                      value={
                        doc.income_tax_treatment
                          ? t(`documents.detail.einkommensteuer.${doc.income_tax_treatment}`)
                          : null
                      }
                    />
                  )}
                </div>
              </Section>

              {/* Order number and the service dates. They sat in Rechnungsdaten on the overview,
                  where they pushed the three fields anyone actually opens this screen for (number,
                  invoice date, due date) into a second row. They are looked at when something
                  specific is being checked, which is what this tab is for. */}
              <Section
                title={t("documents.detail.section.leistungsdaten")}
                editable
                editDisabled={!canEdit("leistungsdaten")}
                isEditing={isEdit("leistungsdaten")}
                saving={cardSaving}
                onEdit={() => startEdit("leistungsdaten")}
                onCancel={cancel}
                onSave={save}
              >
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field
                    edit={isEdit("leistungsdaten")}
                    label={t("documents.detail.field.auftragsnummer")}
                    value={doc.order_number}
                    formValue={form.order_number}
                    onChange={(v) => set("order_number", v)}
                  />
                  <Field
                    edit={isEdit("leistungsdaten")}
                    label={t("documents.detail.field.leistungsdatum")}
                    type="date"
                    confidence={confidence.serviceDate}
                    value={formatDate(doc.service_date)}
                    formValue={form.service_date}
                    onChange={(v) => set("service_date", v)}
                  />
                  <Field
                    edit={isEdit("leistungsdaten")}
                    label={t("documents.detail.field.leistungVon")}
                    type="date"
                    value={formatDate(doc.service_period_from)}
                    formValue={form.service_period_from}
                    onChange={(v) => set("service_period_from", v)}
                  />
                  <Field
                    edit={isEdit("leistungsdaten")}
                    label={t("documents.detail.field.leistungBis")}
                    type="date"
                    value={formatDate(doc.service_period_to)}
                    formValue={form.service_period_to}
                    onChange={(v) => set("service_period_to", v)}
                    min={form.service_period_from}
                    error={dateErrors.service_period_to}
                  />
                </div>
              </Section>

              {/* Weitere Angaben (additional extracted fields — "no data loss") */}
              <Section
                title={t("documents.detail.section.weitere")}
                editable
                editDisabled={!canEdit("weitere")}
                isEditing={isEdit("weitere")}
                saving={cardSaving}
                onEdit={() => startEdit("weitere")}
                onCancel={cancel}
                onSave={save}
              >
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field
                    edit={isEdit("weitere")}
                    label={t("documents.detail.field.anschriftSteller")}
                    value={doc.issuer_address}
                    formValue={form.issuer_address}
                    onChange={(v) => set("issuer_address", v)}
                  />
                  <Field
                    edit={isEdit("weitere")}
                    label={t("documents.detail.field.empfaenger")}
                    value={doc.recipient_name}
                    formValue={form.recipient_name}
                    onChange={(v) => set("recipient_name", v)}
                  />
                  <Field
                    edit={isEdit("weitere")}
                    label={t("documents.detail.field.kundennummer")}
                    copy
                    value={doc.customer_number}
                    formValue={form.customer_number}
                    onChange={(v) => set("customer_number", v)}
                  />
                  <Field
                    edit={isEdit("weitere")}
                    label={t("documents.detail.field.zahlungsart")}
                    value={doc.payment_method}
                    formValue={form.payment_method}
                    onChange={(v) => set("payment_method", v)}
                  />
                  <Field
                    edit={isEdit("weitere")}
                    label={t("documents.detail.field.verwendungszweck")}
                    copy
                    value={doc.payment_reference}
                    formValue={form.payment_reference}
                    onChange={(v) => set("payment_reference", v)}
                  />
                  <Field
                    edit={isEdit("weitere")}
                    label={t("documents.detail.field.empfaengerAnschrift")}
                    value={doc.recipient_address}
                    formValue={form.recipient_address}
                    onChange={(v) => set("recipient_address", v)}
                  />
                  <Field
                    edit={isEdit("weitere")}
                    label={t("documents.detail.field.steuerhinweis")}
                    value={doc.tax_note}
                    formValue={form.tax_note}
                    onChange={(v) => set("tax_note", v)}
                  />
                </div>
                {/* Full width under the grid: a service description is a sentence, not a field
                    value, and in a third of a row it wrapped to four lines. Moved here with the
                    issuer's address, off the assignment card, which is now only the four things
                    that decide where an invoice belongs. */}
                <div className="mt-4">
                  {isEdit("weitere") ? (
                    <div className="space-y-1">
                      <span className="text-sm text-muted-foreground">
                        {t("documents.detail.field.leistungsbeschreibung")}
                      </span>
                      <Textarea
                        value={form.service_description}
                        onChange={(e) => set("service_description", e.target.value)}
                        rows={2}
                      />
                    </div>
                  ) : doc.service_description ? (
                    <div>
                      <div className="text-sm text-muted-foreground">
                        {t("documents.detail.field.leistungsbeschreibung")}
                      </div>
                      <p className="mt-1 text-base text-foreground">{doc.service_description}</p>
                    </div>
                  ) : null}
                </div>
              </Section>

              {/* Where this document came in. Lifted out of the sticky preview column: it is
                  provenance, looked at once when something looks wrong, and it was occupying the
                  half of the screen meant for reading the document itself. */}
              <Section title={t("documents.detail.section.eingang")}>
                <div className="flex items-center justify-between text-base">
                  <span className="text-muted-foreground">
                    {t("documents.detail.meta.eingangskanal")}
                  </span>
                  <ChannelBadge channel={doc.intake_channel} />
                </div>
                <Separator className="my-3" />
                <div className="text-base">
                  <Meta
                    label={t("documents.detail.meta.eingegangen")}
                    value={formatDateTime(doc.created_at)}
                  />
                  <Meta
                    label={t("documents.detail.meta.faellig")}
                    value={formatDate(doc.due_date)}
                  />
                  {/* `source` is dropped, not moved. It printed the raw column -- "mailbox",
                      lowercase and untranslated -- directly under Eingangskanal, which says the
                      same thing in the reader's language. */}
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-muted-foreground">
                      {t("documents.detail.meta.belegart")}
                    </span>
                    {doc.document_type ? (
                      <DocumentTypeBadge documentType={doc.document_type} />
                    ) : (
                      <span className="text-foreground">—</span>
                    )}
                  </div>
                </div>
              </Section>

              {doc.extracted && <RawDataDialog extracted={doc.extracted} />}
            </TabsContent>

            {/* Tab: Lieferant — supplier master data & bank/transfer details */}
            <TabsContent value="lieferant" className="mt-6 space-y-6">
              <Section title={t("documents.detail.section.lieferant")} anchorId={SUPPLIER_ANCHOR}>
                {doc.supplier_id && supplier ? (
                  <div className="grid gap-x-12 gap-y-3.5 sm:grid-cols-2">
                    <FactList
                      facts={[
                        {
                          label: t("documents.detail.lieferant.name"),
                          value: supplier.name,
                          node: (
                            <Link
                              to="/suppliers/$id"
                              params={{ id: supplier.id }}
                              className="underline decoration-muted-foreground/40 underline-offset-4 transition-colors hover:text-brand-dark hover:decoration-brand"
                            >
                              {supplier.name}
                            </Link>
                          ),
                        },
                        { label: t("documents.detail.lieferant.ustId"), value: supplier.vat_id },
                        {
                          label: t("documents.detail.lieferant.ansprechpartner"),
                          value: supplier.contact_person,
                        },
                      ]}
                    />
                    <FactList
                      facts={[
                        {
                          label: t("documents.detail.lieferant.anschrift"),
                          value: supplier.address,
                        },
                        {
                          label: t("documents.detail.lieferant.telefon"),
                          value: supplier.phone,
                        },
                      ]}
                    />
                  </div>
                ) : (
                  <p className="text-base text-muted-foreground">
                    {t("documents.detail.lieferant.none")}
                  </p>
                )}
              </Section>

              {doc.supplier_id && supplier && (
                <Section title={t("documents.detail.lieferant.konten.titel")}>
                  {/* Master data, nothing else: this is who the supplier is and where they bank.
                      Paying is an act on THIS invoice, so the button lives on the Zahlung tab. */}
                  <PaymentAccounts {...paymentAccountsPanel} />
                  {/* Somebody looking at the IBANs is often about to pay, and the button they
                      expect beside them is one tab over. Say so, and take them to it. */}
                  {!paymentsHandledExternally && (
                    <p className="mt-4 text-base text-muted-foreground">
                      <Trans
                        i18nKey="documents.detail.lieferant.konten.zahlungHinweis"
                        values={{ tab: t("documents.detail.tab.payment") }}
                        components={{
                          tabLink: (
                            <button
                              type="button"
                              onClick={() => jumpZu("zahlung", TRANSFER_ANCHOR)}
                              className="cursor-pointer font-medium text-brand-dark underline decoration-brand/40 underline-offset-4 transition-colors hover:decoration-brand"
                            />
                          ),
                        }}
                      />
                    </p>
                  )}
                </Section>
              )}
            </TabsContent>

            <BankAccountDialog
              open={accountChoiceOpen}
              onOpenChange={setAccountChoiceOpen}
              existingIbans={allAccounts.map((k) => k.iban)}
              saving={newSuppliersAccount.isPending}
              labels={{
                title: t("suppliers.detail.bankAccounts.dialog.title"),
                iban: t("suppliers.detail.bankAccounts.col.iban"),
                bic: t("suppliers.detail.bankAccounts.col.bic"),
                bank: t("suppliers.detail.bankAccounts.col.bank"),
                cancel: t("suppliers.detail.bankAccounts.dialog.cancel"),
                save: t("suppliers.detail.bankAccounts.dialog.save"),
                invalidIban: t("suppliers.detail.bankAccounts.toast.invalid"),
                duplicateIban: t("suppliers.detail.bankAccounts.toast.alreadyExists"),
              }}
              onSave={(input) =>
                newSuppliersAccount.mutate(input, {
                  onSuccess: () => {
                    setAccountChoiceOpen(false);
                    toast.success(
                      t("suppliers.detail.bankAccounts.toast.added", {
                        iban: formatIBAN(input.iban),
                      }),
                    );
                  },
                  onError: (e) =>
                    toast.error(
                      t("documents.detail.toast.fehlgeschlagen", { error: errorText(e) }),
                    ),
                })
              }
            />

            <TabsContent value="verlauf" className="mt-4 space-y-6">
              {/* Notes first. It is the only thing on this tab a person WRITES, and it was
                  last, under the OCR text and the processing log, so adding a note meant
                  scrolling past two things nobody opens this tab for. Then the mail it
                  arrived in, then what the machine did with it, then the raw read text. */}

              {/* E-Mail — envelope metadata of the source email (Briefing Screen 2), only for
                  mail-imported invoices with a matching processing_log entry. */}
              {doc.intake_channel === "email" && emailLog && (
                <Section title={t("documents.detail.section.email")}>
                  <Meta
                    label={t("documents.detail.meta.betreff")}
                    value={emailLog.subject ?? "—"}
                  />
                  <Meta
                    label={t("documents.detail.meta.absender")}
                    value={emailLog.sender ?? "—"}
                  />
                  <Meta
                    label={t("documents.detail.meta.gesendetAm")}
                    value={formatDateTime(emailLog.sent_at)}
                  />
                  {emailLog.body && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-base text-brand-dark">
                        {t("documents.detail.mailtextShow")}
                      </summary>
                      <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">
                        {emailLog.body}
                      </pre>
                    </details>
                  )}
                </Section>
              )}

              {/* 7. Volltext */}
              {fullText && (
                <Section title={t("documents.detail.section.volltext")}>
                  <details>
                    <summary className="cursor-pointer text-base text-brand-dark">
                      {t("documents.detail.volltextShow")}
                    </summary>
                    <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">
                      {fullText}
                    </pre>
                  </details>
                </Section>
              )}

              {/* 3. Notizen & Verlauf */}
              <Section title={t("documents.detail.section.notizen")} anchorId={NOTES_ANCHOR}>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={t("documents.detail.notiz.placeholder")}
                    rows={2}
                    className="flex-1"
                  />
                  <Button
                    onClick={noteSave}
                    disabled={!note.trim() || addNote.isPending}
                    className="sm:self-start"
                  >
                    {t("documents.detail.notiz.save")}
                  </Button>
                </div>
                <div className="mt-4">
                  {historyQ.isLoading ? (
                    <Skeleton className="h-16 w-full" />
                  ) : generalHistory.length > 0 ? (
                    <ol className="space-y-3">
                      {generalHistory.map((v) => (
                        <li
                          key={v.id}
                          data-tour={
                            v.type === "not_relevant"
                              ? "invoice-detail-history-not-relevant"
                              : undefined
                          }
                          className="flex gap-3"
                        >
                          <span
                            className={cn(
                              "mt-1.5 size-2 shrink-0 rounded-full",
                              v.type === "note"
                                ? "bg-brand"
                                : v.type === "deletion"
                                  ? "bg-red-500"
                                  : "bg-muted-foreground/50",
                            )}
                          />
                          <div className="min-w-0">
                            <p className="text-base font-medium text-foreground">
                              {historyTypeLabel(v.type, t)}
                            </p>
                            {/* Field changes are listed one per row rather than run together on a
                                line: the point of the entry is that each value is checkable on its
                                own. `lines` is written by the save; older entries and entries from
                                the database triggers only have `text`, so that is the fallback. */}
                            {historyRows(v, t).length > 0 ? (
                              <ul className="mt-0.5 space-y-0.5">
                                {historyRows(v, t).map((line, i) => (
                                  <li key={i} className="text-base text-foreground">
                                    {line}
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                            <p className="mt-0.5 text-sm text-muted-foreground">
                              {v.actor ?? t("documents.detail.actorSystem")} ·{" "}
                              {formatDateTime(v.created_at)}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-base text-muted-foreground">
                      {t("documents.detail.notiz.empty")}
                    </p>
                  )}
                </div>
              </Section>
            </TabsContent>
          </Tabs>
        </div>
      </div>

      {/* Unsaved edits. Deliberately NOT a native confirm(): it names the fields, so the choice is
          informed rather than "are you sure?". Both routes into it -- a tab click and leaving the
          invoice -- ask the same question, because from where the person is sitting they are the
          same event: the form is about to close. */}
      <AlertDialog
        open={discardQuestion}
        onOpenChange={(o) => {
          if (!o) nextEdit();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("documents.detail.unsavedChanges.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("documents.detail.unsavedChanges.body", {
                count: changedFields.length,
                fields: changedFields.join(", "),
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={nextEdit}>
              {t("documents.detail.unsavedChanges.continueEditing")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={changesDiscard}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("documents.detail.unsavedChanges.discard")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reassignment confirmation: overwriting an already-set company/property is explicit. */}
      <AlertDialog open={reassign != null} onOpenChange={(o) => !o && setReassign(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("documents.detail.zuordnung.reassignTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("documents.detail.zuordnung.reassignDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="space-y-1 rounded-lg bg-muted/40 px-3 py-2 text-base text-foreground">
            {reassign?.lines.map((line) => (
              <li key={line} className="font-medium">
                {line}
              </li>
            ))}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("documents.detail.action.abbrechen")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                reassign &&
                commitSave(
                  reassign.changes,
                  reassign.before,
                  reassign.labels,
                  reassign.changeLines,
                  reassign.isAssignment,
                )
              }
            >
              {t("documents.detail.zuordnung.reassignConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// Approval flow as an ordered progress display: every stage is shown, the ones before the current
// one read as "done", and the current one is highlighted in brand colour. The same full row renders
// at every width — mobile just wraps it onto more lines instead of showing a cut-down substitute —
// so nothing scrolls and nothing is hidden. Read-only — actual transitions go through the gated

/**
 * A short hover label saying what a value IS.
 *
 * Deliberately one noun phrase, not a sentence: the header is dense with figures whose meaning is
 * obvious once you know the system, and the question a reader has is "what is this?", not "explain
 * this to me". A paragraph in a tooltip is read by nobody.
 */
/**
 * "None", said as a decision rather than an absence.
 *
 * An empty property or category renders as "—", which is indistinguishable from a field nobody has
 * looked at yet. Once a person has chosen "none" the stamp is on the row, so the value can say so
 * -- otherwise the attention card stops asking while the field still looks unanswered, which reads
 * like the card gave up rather than like somebody decided.
 */
function NoChoiceValue() {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="text-muted-foreground">{t("documents.detail.eingabe.keine")}</span>
      {/* The provenance chip this screen already uses everywhere else, rather than a second one
          that means the same thing. `hasValue` is true on purpose: the value here IS the decision,
          and fieldSourceKey renders nothing at all when it is false. */}
      <SourceBadge source="human" hasValue />
    </span>
  );
}

// `label` is a node, not a string: most of these are one noun phrase, but the review chip needs
// to list the actual reasons rather than repeat its own name back at the reader.
/**
 * InfoTip that does something when clicked.
 *
 * Separate from InfoTip rather than an optional prop on it: a tooltip you may click and one you may
 * only read want different cursors, different affordances and different elements underneath, and
 * a `cursor-help` span that silently became interactive is the version nobody notices is clickable.
 */
// The ladder takes a router-agnostic link. Declared at module scope, not inside the page: a
// component identity that changes every render would remount the circle it draws.
const LadderLink: WorkflowLadderLinkComponent = forwardRef<
  HTMLAnchorElement,
  WorkflowLadderLinkProps
>(function LadderLink({ to, className, "aria-label": ariaLabel }, ref) {
  return <Link ref={ref} to={to} className={className} aria-label={ariaLabel} />;
});

const APPROVAL_ACTION_ICON: Record<ApprovalActionId, typeof Check> = {
  complete: CircleCheck,
  send_for_review: Send,
  approve: Check,
  final_approve: CheckCheck,
  return_with_query: MessageCircleQuestion,
  reject: X,
};

// Gated action buttons (Briefing Screen 6): only the actions `nextLegalActions` returned for the

// KEEP IN SYNC with IBAN_CHANGE_LOOKBACK_DAYS in supabase/functions/payment-initiate/index.ts.
// This is only the client-side PREVIEW banner; payment-initiate's own copy is the real,
// server-side hard-stop. Changing one without the other means the UI warning and the actual
// payment block disagree — the UI could show no warning while the server still blocks the
// payment, or vice versa. No shared config exists between the Deno function runtime and this
// app to enforce this mechanically; see docs/BANKSAPI_PAYMENT_INITIATION.md open questions
// (the 90-day figure itself is also still an open business question, not just this duplication).
const IBAN_CHANGE_LOOKBACK_DAYS = 90;

function paymentOrderStatusLabel(
  t: ReturnType<typeof useTranslation>["t"],
  status: string,
): string {
  return t(`documents.detail.lieferant.zahlung.statusValue.${status}`, { defaultValue: status });
}

// "Jetzt bezahlen" — trigger a BANKSapi payment for this invoice (docs/BANKSAPI_PAYMENT_INITIATION.md,
// migration 0081). Role-gated client-side for UX only; the payment-initiate Edge Function is the
// real authorization boundary and re-checks supervisor/admin/super_admin server-side. Hidden
// entirely (not just disabled) for anyone else, matching the existing "whoever may not approve
// doesn't see the button" convention (Screen 6, docs/ROLES_AND_ACCESS.md).
function NowPaySection({
  doc,
  supplier,
  suggestedAccount,
  chipsFor,
}: {
  doc: Document;
  supplier: Supplier;
  /** The account this invoice named, which is what the dialog opens on. Null falls back to the default. */
  suggestedAccount: string | null;
  /** What is true of an account, in the host's words, so the list says which is which. */
  chipsFor: (id: string) => AccountChip[];
}) {
  const { t } = useTranslation();
  const { appUserId } = useAuth();
  // The granted permission alone. A role check beside it would silently override what Team & Rollen
  // says, which is the whole point of the permission existing. Asked of the person being ACTED AS,
  // like every other gate on this screen -- this section is a separate component, so it resolves
  // that itself rather than taking it as a prop (React Query dedupes the underlying reads).
  const { canAlsPerson, isForeignIdentity } = useActingCapabilities();
  const canTriggerPayment = canAlsPerson(PERMISSIONS.paymentsWrite);

  const ordersQ = usePaymentOrders(doc.id);
  const accountsQ = useBankAccounts();
  const recipientAccountsQ = useSupplierBankAccounts(supplier.id);
  const newAccount = useAddSupplierBankAccount(supplier.id);
  const initiatePayment = useInitiatePayment();
  const cancelPayment = useCancelPaymentOrder();

  const [open, setOpen] = useState(false);
  const [bankAccountId, setBankAccountId] = useState("");
  // Which of the SUPPLIER's accounts gets paid. An id, never a typed IBAN: the choice is always
  // one of the accounts on file, so there is no path from this dialog to an arbitrary destination.
  const [recipientAccountId, setRecipientAccountId] = useState("");
  // The amount is editable -- a part payment, or a corrected sum where the invoice total is wrong.
  // Held as a string so a half-typed "12," is not silently rewritten while it is being entered.
  const [amountInput, setAmountInput] = useState("");
  const [newIbanOpen, setNewIbanOpen] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  // Fallback for when the synchronous-popup trick in confirm() still gets blocked (some browsers
  // block window.open("", "_blank") itself outside a "trusted" click) — kept until the attempt
  // leaves pending_sca, so there's always a real, unambiguous click available to open it.
  const [pendingWebformUrl, setPendingWebformUrl] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);

  // WITHOUT THE PAY PERMISSION THE BUTTON IS SHOWN, DISABLED, WITH THE REASON ON HOVER. It used to
  // be hidden outright, following the "whoever may not approve does not see the button" convention
  // in docs/ROLES_AND_ACCESS.md. That convention hides a button somebody else will press; this one
  // is the last step of an invoice they are otherwise working on, and a control that is simply
  // absent reads as "this invoice cannot be paid" rather than "not by you" (client, 09.09.2026).
  if (!canTriggerPayment) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          {/* A disabled button does not reliably fire hover events, so the reason needs a
              focusable host. */}
          <span tabIndex={0} className="inline-block">
            <Button type="button" size="sm" disabled className="pointer-events-none">
              <Send className="mr-1.5 size-4" />
              {t("documents.detail.lieferant.zahlung.jetztBezahlen")}
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>{t("documents.detail.zahlung.keineZahlBerechtigung")}</TooltipContent>
      </Tooltip>
    );
  }

  const ordersLoading = ordersQ.isLoading;
  const accountsLoading = accountsQ.isLoading;
  const orders = ordersQ.data ?? [];
  const latest = orders[0] ?? null;
  const hasOpenAttempt =
    !!latest &&
    (latest.status === "draft" ||
      latest.status === "pending_sca" ||
      latest.status === "authorized");
  // Both company_id fields are nullable — a plain === would let two unrelated "no company
  // assigned" rows match each other, offering an unverified account as a payment source for an
  // unclassified invoice. Both sides must be a real, equal, non-null id.
  const accounts = (accountsQ.data ?? []).filter(
    (a) =>
      !!doc.company_id && a.company_id === doc.company_id && !!a.provider_account_ref && !!a.iban,
  );

  // A masked IBAN is on file so somebody can complete it, and is not a thing money can be sent to.
  // payment-initiate refuses one too; leaving it out of the list means nobody gets that far.
  const recipientAccountsLoading = recipientAccountsQ.isLoading;
  const recipientAccounts = (recipientAccountsQ.data ?? []).filter(
    (k) => k.is_active && k.is_payable !== false && !!k.iban && ibanChecksumOk(k.iban),
  );
  const recipientAccount = recipientAccounts.find((k) => k.id === recipientAccountId) ?? null;
  const amount = parseDecimalText(amountInput) ?? Number.NaN;
  const amountAboveLimit = Number.isFinite(amount) && amount > PAYMENT_AMOUNT_MAX;
  const amountValid =
    Number.isFinite(amount) &&
    !amountAboveLimit &&
    amountProblem("money", amountInput, PAYMENT_AMOUNT_LIMITS) === null;

  // 'approved_final' IS the "awaiting payment" state (migration 0037/0048). UX gate
  // only — payment-initiate enforces this server-side too, since that's the real authorization
  // boundary.
  const alreadyPaid = !!doc.paid_at || (!!latest && latest.status === "executed");

  // SOME REASONS END THE CONVERSATION. "Already paid" and "collected by direct debit" are not
  // obstacles on the way to paying, they are statements that paying is not the thing to do at all.
  // Listing them beside "must first be approved by the supervisor" produced a tooltip that
  // contradicted itself: an invoice that is already paid does not need approving, and a reader
  // cannot tell which half to believe. When one of these holds, it is the whole answer.
  const finalReason = alreadyPaid
    ? t("documents.detail.lieferant.zahlung.deaktiviertGrund.bereitsBezahlt")
    : isDirectDebit(doc.payment_method)
      ? t("documents.detail.lieferant.zahlung.deaktiviertGrund.lastschrift")
      : null;

  const disabledReasons = finalReason
    ? [finalReason]
    : [
        !recipientAccountsLoading &&
          recipientAccounts.length === 0 &&
          t("documents.detail.lieferant.zahlung.deaktiviertGrund.keinIban"),
        doc.workflow_status !== "approved_final" &&
          t("documents.detail.lieferant.zahlung.deaktiviertGrund.nichtFreigegeben"),
        // The two-person rule. payment-initiate and payment_orders' INSERT policy both refuse this
        // too; saying so here is what turns a refusal into an explanation.
        //
        // ACTING AS SOMEBODY ELSE DOES NOT LIFT IT, and the wording has to say so. The policy compares
        // invoices.approved_by against the JWT's email (migration 20260829150000), i.e. the account
        // that logged in -- it knows nothing about the identity picked in "Handeln als". So the block
        // is right, but "You approved this invoice" read as a lie while acting as Petra, who did not:
        // it named the wrong person and left the reader to guess why switching identity changed
        // nothing. The second sentence exists to answer that.
        !!doc.approved_by &&
          doc.approved_by === appUserId &&
          t(
            isForeignIdentity
              ? "documents.detail.lieferant.zahlung.deaktiviertGrund.selbstFreigegebenFremd"
              : "documents.detail.lieferant.zahlung.deaktiviertGrund.selbstFreigegeben",
          ),
        // While ordersQ/accountsQ are still loading, their ?? [] fallback is indistinguishable from
        // "genuinely none found" — show a neutral loading reason instead of guessing at one derived
        // from data that hasn't arrived yet (a supervisor would otherwise briefly see "no bank
        // account found" on a company that has one).
        ordersLoading || accountsLoading || recipientAccountsLoading
          ? t("documents.detail.lieferant.zahlung.deaktiviertGrund.wirdGeladen")
          : null,
        !ordersLoading &&
          hasOpenAttempt &&
          t("documents.detail.lieferant.zahlung.deaktiviertGrund.offenerVersuch"),
        !accountsLoading &&
          accounts.length === 0 &&
          t("documents.detail.lieferant.zahlung.deaktiviertGrund.keinKonto"),
      ].filter((reason): reason is string => !!reason);

  function openDialog() {
    setIdempotencyKey(crypto.randomUUID());
    setBankAccountId(accounts[0]?.id ?? "");
    // Opens on the account THIS invoice named, so the common case is one click. Whoever is paying
    // can still switch to any other account the supplier has, or add one.
    const suggested = recipientAccounts.find((k) => k.id === suggestedAccount);
    setRecipientAccountId(
      (suggested ?? recipientAccounts.find((k) => k.is_default) ?? recipientAccounts[0])?.id ?? "",
    );
    setAmountInput(doc.amount_gross != null ? formatDecimalInput(doc.amount_gross, 2) : "");
    setNewIbanOpen(false);
    setPendingWebformUrl(null);
    setOpen(true);
  }

  function confirm() {
    if (!bankAccountId || !recipientAccountId || !amountValid) return;
    // Open a blank tab SYNCHRONOUSLY, in the same call stack as this click (AlertDialogAction's
    // onClick), then redirect it once the webform URL comes back from the async mutation.
    // Browsers' popup-block heuristics key off "was this window.open() a direct, synchronous
    // continuation of a user gesture" — a window.open() called from inside the mutation's
    // onSuccess callback (after an awaited network round trip) fails that check and gets silently
    // blocked. Deliberately no "noopener": the returned handle is needed to redirect it later.
    const popup = window.open("", "_blank");
    initiatePayment.mutate(
      {
        invoiceId: doc.id,
        bankAccountId,
        idempotencyKey,
        recipientAccountId: recipientAccountId,
        amount: amount,
      },
      {
        onSuccess: (data) => {
          setOpen(false);
          if (data.webformUrl) {
            setPendingWebformUrl(data.webformUrl);
            if (popup && !popup.closed) {
              popup.location.href = data.webformUrl;
            } else {
              // The synchronous open above was itself blocked (happens on some strict configs) —
              // one more best-effort attempt; if that's also blocked, the status line below still
              // offers a manual "open" link for as long as the attempt stays pending_sca.
              window.open(data.webformUrl, "_blank", "noopener,noreferrer");
            }
            toast.success(t("documents.detail.lieferant.zahlung.ausgeloest"));
          } else {
            popup?.close(); // no webform needed (e.g. mock auto-complete) — close the blank tab
            if (data.paymentOrder.status === "executed") {
              toast.success(t("documents.detail.lieferant.zahlung.sofortAusgefuehrt"));
            } else if (data.paymentOrder.status === "failed") {
              toast.error(
                t("documents.detail.lieferant.zahlung.sofortFehlgeschlagen", {
                  reason: data.paymentOrder.status_reason ?? "—",
                }),
              );
            } else {
              toast.success(t("documents.detail.lieferant.zahlung.ausgeloest"));
            }
          }
        },
        onError: (e) => {
          popup?.close();
          // The dialog stays open here (unlike onSuccess) so the user can retry immediately —
          // but payment-initiate's idempotency check returns any existing row for a repeated key
          // VERBATIM, including one it already marked 'failed' server-side before this error was
          // thrown. Without a fresh key, "try again" would silently replay the same failure
          // instead of actually calling BANKSapi again. payment_orders' own design is one row per
          // ATTEMPT, so a retry belongs on a new row, same as reopening the dialog already does
          // via openDialog().
          setIdempotencyKey(crypto.randomUUID());
          toast.error(
            t("documents.detail.toast.fehlgeschlagen", {
              error: errorText(e),
            }),
          );
        },
      },
    );
  }

  // Abandon a stuck attempt (SCA webform never completed, tab closed by mistake, etc.) so
  // "Jetzt bezahlen" is clickable again — otherwise hasOpenAttempt keeps the button disabled with
  // no way out short of editing the database.
  function cancelAttempt() {
    if (!latest) return;
    cancelPayment.mutate(
      { paymentOrderId: latest.id, invoiceId: doc.id },
      {
        onSuccess: () => {
          setCancelOpen(false);
          setPendingWebformUrl(null);
          toast.success(t("documents.detail.lieferant.zahlung.abbrechenToast"));
        },
        onError: (e) =>
          toast.error(
            t("documents.detail.toast.fehlgeschlagen", {
              error: errorText(e),
            }),
          ),
      },
    );
  }

  return (
    <div className="mt-4 space-y-2">
      {latest && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{t("documents.detail.lieferant.zahlung.status")}</span>
          <div className="flex items-center gap-2">
            <span className="font-medium text-foreground">
              {paymentOrderStatusLabel(t, latest.status)}
            </span>
            {hasOpenAttempt && (
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                {t("documents.detail.lieferant.zahlung.attemptAbbrechen")}
              </button>
            )}
          </div>
        </div>
      )}
      {/* Fallback in case the synchronous window.open() trick in confirm() still got blocked —
          a real click here always works, unlike a further programmatic attempt would. */}
      {latest?.status === "pending_sca" && pendingWebformUrl && (
        <a
          href={pendingWebformUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-sm text-brand-dark underline-offset-4 hover:underline"
        >
          {t("documents.detail.lieferant.zahlung.webformOeffnen")}
          <ExternalLink className="size-3" />
        </a>
      )}
      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("documents.detail.lieferant.zahlung.abbrechenConfirmTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("documents.detail.lieferant.zahlung.abbrechenConfirmBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("documents.detail.workflow.abbrechen")}</AlertDialogCancel>
            <AlertDialogAction disabled={cancelPayment.isPending} onClick={cancelAttempt}>
              {t("documents.detail.lieferant.zahlung.attemptAbbrechen")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {disabledReasons.length > 0 ? (
        <Tooltip>
          <TooltipTrigger asChild>
            {/* Native disabled buttons don't reliably fire hover/pointer events in every
                  browser (Button applies disabled:pointer-events-none) -- wrap in a focusable
                  span so the tooltip still triggers on hover and keyboard focus. */}
            <span tabIndex={0} className="inline-block">
              <Button type="button" size="sm" disabled className="pointer-events-none">
                <Send className="mr-1.5 size-4" />
                {t("documents.detail.lieferant.zahlung.jetztBezahlen")}
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>
            <ul className="list-disc space-y-0.5 pl-3.5">
              {disabledReasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </TooltipContent>
        </Tooltip>
      ) : (
        <Button type="button" size="sm" disabled={initiatePayment.isPending} onClick={openDialog}>
          <Send className="mr-1.5 size-4" />
          {t("documents.detail.lieferant.zahlung.jetztBezahlen")}
        </Button>
      )}
      {/* A Dialog, not an AlertDialog: this one closes on a click outside. Nothing is lost by
          backing out of it, and Radix's AlertDialog blocks outside clicks in a way no prop can
          undo. */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("documents.detail.lieferant.zahlung.confirmTitle")}</DialogTitle>
            <DialogDescription>
              {t("documents.detail.lieferant.zahlung.confirmBody", {
                recipient: supplier.name,
                amount: formatEUR(amountValid ? amount : (doc.amount_gross ?? 0)),
              })}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-base">
            <div>
              <Label className="text-sm text-muted-foreground">
                {t("documents.detail.lieferant.zahlung.anKonto")}
              </Label>
              <Select value={recipientAccountId} onValueChange={setRecipientAccountId}>
                {/* h-auto: the value is two lines, and the default single-line height crushed them
                    together against the edges of the control. */}
                <SelectTrigger className="mt-1 h-auto py-2">
                  <SelectValue placeholder={t("documents.detail.lieferant.zahlung.kontoWaehlen")} />
                </SelectTrigger>
                <SelectContent>
                  {recipientAccounts.map((k) => (
                    <SelectItem key={k.id} value={k.id}>
                      {/* Two lines: an IBAN and its provenance on one line ran wider than the
                          dialog and pushed the whole modal into a horizontal scroll. */}
                      <span className="flex flex-col gap-1 py-0.5 text-left">
                        {/* The same marks as the supplier panel, beside the number they qualify,
                            so an account reads the same way wherever it appears. */}
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-mono">{formatIBAN(k.iban)}</span>
                          <AccountChips
                            chips={chipsFor(k.id)}
                            infoLabel={t("documents.detail.lieferant.zahlkonto.chip.info")}
                          />
                        </span>
                        {(k.bank_name || k.bic) && (
                          <span className="text-xs text-muted-foreground">
                            {[k.bank_name, k.bic].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {/* An account nobody has vouched for yet is exactly the case this warning exists
                  for, so it is said here, where the money is about to move, not only on the panel. */}
              {recipientAccount && !recipientAccount.confirmed_at && (
                <p className="mt-1 flex items-start gap-1.5 text-sm text-amber-800">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                  {t("documents.detail.lieferant.konten.neuHinweis")}
                </p>
              )}

              {/* The same dialog the supplier screen uses, so the IBAN is validated the same way
                  here. The bespoke form this replaces had no check at all: any text enabled Save
                  and the only thing that stopped it was the database. */}
              {/* No hover fill: it sits flush against the field above with no padding of its own,
                  so a ghost button's background lit up a bar wider than the text it belongs to. */}
              {/* No hover fill: it sits flush against the field above with no padding of its own,
                  so a ghost button's background lit up a bar wider than the text it belongs to.
                  gap-0 and an inline icon so the plus reads as part of the word, and so the hover
                  underline runs under it: Button is inline-flex, and a line drawn on a flex
                  container never reaches a flex-item icon. */}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="group mt-1 h-auto gap-0 px-0 text-sm hover:bg-transparent hover:text-brand-dark"
                onClick={() => setNewIbanOpen(true)}
              >
                <span className="underline-offset-4 group-hover:underline">
                  <Plus className="inline size-3.5 align-[-0.15em]" />
                  {t("documents.detail.lieferant.zahlung.neuesKonto.hinzufuegen")}
                </span>
              </Button>
              <BankAccountDialog
                open={newIbanOpen}
                onOpenChange={setNewIbanOpen}
                existingIbans={(recipientAccountsQ.data ?? []).map((k) => k.iban)}
                saving={newAccount.isPending}
                labels={{
                  title: t("suppliers.detail.bankAccounts.dialog.title"),
                  iban: t("suppliers.detail.bankAccounts.col.iban"),
                  bic: t("suppliers.detail.bankAccounts.col.bic"),
                  bank: t("suppliers.detail.bankAccounts.col.bank"),
                  cancel: t("suppliers.detail.bankAccounts.dialog.cancel"),
                  save: t("suppliers.detail.bankAccounts.dialog.save"),
                  invalidIban: t("suppliers.detail.bankAccounts.toast.invalid"),
                  duplicateIban: t("suppliers.detail.bankAccounts.toast.alreadyExists"),
                }}
                onSave={(input) =>
                  newAccount.mutate(input, {
                    onSuccess: (id) => {
                      // Adding an account here is always a step towards paying it, so it becomes
                      // the selected recipient straight away.
                      setRecipientAccountId(id);
                      setNewIbanOpen(false);
                      toast.success(
                        t("suppliers.detail.bankAccounts.toast.added", {
                          iban: formatIBAN(input.iban),
                        }),
                      );
                    },
                    onError: (e) =>
                      toast.error(
                        t("documents.detail.toast.fehlgeschlagen", { error: errorText(e) }),
                      ),
                  })
                }
              />
            </div>

            <div>
              <Label className="text-sm text-muted-foreground">
                {t("documents.detail.lieferant.betrag")}
              </Label>
              <AmountInput
                className="mt-1 tabular-nums"
                kind="money"
                limits={PAYMENT_AMOUNT_LIMITS}
                value={amountInput}
                onValueChange={setAmountInput}
              />
              {amountInput.trim() === "" && (
                <FieldErrorText text={t("amountField.problem.required")} />
              )}
              {amountAboveLimit && (
                <FieldErrorText
                  text={t("amountField.problem.aboveLimit", {
                    limit: formatEUR(PAYMENT_AMOUNT_MAX),
                  })}
                />
              )}
              {/* Paying something other than the invoice total is allowed, but never silently:
                  a part payment and a typo look identical until one of them is pointed out. */}
              {/* The line always occupies its row, so typing a different amount does not push the
                  summary card below it down by a line. */}
              <p className="mt-1 min-h-[1.25rem] text-sm text-amber-800">
                {amountValid && doc.amount_gross != null && amount !== doc.amount_gross
                  ? t("documents.detail.lieferant.zahlung.betragWeichtAb", {
                      amount: formatEUR(doc.amount_gross),
                    })
                  : null}
              </p>
            </div>

            {/* What is about to leave the account, assembled from the choices above rather than
                from the invoice, so the last thing read before confirming is the transfer itself. */}
            <div className="rounded-lg border border-brand-soft/50 bg-brand-wash p-3">
              <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
                {t("documents.detail.lieferant.zahlung.zusammenfassung")}
              </p>
              <dl className="space-y-1.5 text-base">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {t("documents.detail.lieferant.verwendungszweck")}
                  </dt>
                  <dd className="text-right">{doc.invoice_number ?? "—"}</dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">{t("documents.detail.lieferant.iban")}</dt>
                  <dd className="text-right font-mono">
                    {recipientAccount ? formatIBAN(recipientAccount.iban) : "—"}
                    {recipientAccount && (recipientAccount.bank_name || recipientAccount.bic) && (
                      <span className="block font-sans text-sm text-muted-foreground">
                        {[recipientAccount.bank_name, recipientAccount.bic]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {t("documents.detail.lieferant.betrag")}
                  </dt>
                  <dd className="text-right font-semibold tabular-nums">
                    {amountValid ? formatEUR(amount) : "—"}
                  </dd>
                </div>
              </dl>
            </div>
            <div>
              <Label className="text-sm text-muted-foreground">
                {t("documents.detail.lieferant.zahlung.vonKonto")}
              </Label>
              <Select value={bankAccountId} onValueChange={setBankAccountId}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder={t("documents.detail.lieferant.zahlung.kontoWaehlen")} />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.account_name ?? a.iban ?? a.id}
                      {a.iban ? ` (${formatIBAN(a.iban)})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {t("documents.detail.workflow.abbrechen")}
            </Button>
            {/* Deliberately not a Close: confirm() keeps the dialog open when the call fails, so
                whoever is paying can correct the amount or the account and try again. */}
            <Button
              type="button"
              disabled={
                !bankAccountId || !recipientAccountId || !amountValid || initiatePayment.isPending
              }
              onClick={confirm}
            >
              {t("documents.detail.lieferant.zahlung.bestaetigen")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Payment reconciliation card: derived abgleich status + matched/candidate bank
// transactions with confirm/reject. Matching only links records — no payment is triggered.
// The header's reconciliation badge scrolls here, so the id lives next to both users of it
// rather than as a string typed twice.

function PaymentMatchingSection({
  doc,
  onOpenZahlung,
}: {
  doc: Document;
  onOpenZahlung?: () => void;
}) {
  const { t } = useTranslation();
  const { mayPay, reason: noPaymentRight } = usePaymentRight();
  const emitOnboardingEvent = useEmitOnboardingEvent();
  const matchesQ = useDocumentMatches(doc.id);
  const confirmMatch = useConfirmMatch();
  const rejectMatch = useRejectMatch();
  const unlinkMatch = useUnlinkMatch();
  const closeRemainder = useCloseInvoiceRemainder();
  const reopenRemainder = useReopenInvoiceRemainder();
  // H7 (client meeting 09.09.2026): a CONFIRMED match had no control on this screen at all. Undoing
  // one meant leaving the invoice, finding the transaction again and unlinking from the bank side,
  // which is not where anybody notices the link is wrong.
  const unlinkLabels: UnlinkMatchLabels = {
    action: t("documents.detail.abgleich.trennen"),
    title: t("documents.detail.abgleich.trennenDialog.title"),
    description: t("documents.detail.abgleich.trennenDialog.desc"),
    reasonLabel: t("documents.detail.abgleich.trennenDialog.grundLabel"),
    reasonPlaceholder: t("documents.detail.abgleich.trennenDialog.grundPlaceholder"),
    cancel: t("documents.detail.abgleich.trennenDialog.abbrechen"),
    confirm: t("documents.detail.abgleich.trennenDialog.bestaetigen"),
    running: t("documents.detail.abgleich.trennenDialog.laeuft"),
    done: t("documents.detail.toast.zuordnungGetrennt"),
    failed: (message) => t("documents.detail.toast.fehlgeschlagen", { error: message }),
    unknownError: t("documents.detail.abgleich.trennenDialog.unbekannterFehler"),
  };

  const matches = matchesQ.data ?? [];
  // Per-link allocation, not the transaction total. See headerMatchedSum above.
  const matchedSum = matches
    .filter((m) => m.status === "confirmed")
    .reduce((s, m) => s + Math.abs(m.amount_matched ?? 0), 0);
  // Invoice claims it is already paid (direct debit) AND a bank transaction was found but not yet
  // confirmed: nudge the reviewer to confirm — paid is only set once the match is confirmed.
  const claimsPaid = isDirectDebit(doc.payment_method);
  const hasOpenMatch = matches.some((m) => m.status === "candidate" || m.status === "auto");
  // `hasOpenMatch` passed, same as the header does. Without it this call could only ever return
  // 'open' or 'reconciled', so the card sat on a grey "Nicht abgeglichen" chip with the pending
  // suggestion rendered directly underneath it, while the header two cards up read "Vorschlag
  // offen" about the very same invoice.
  const status = matchingStatus(doc.amount_gross, matchedSum, hasOpenMatch, Boolean(doc.paid_at));
  // The gap between the invoice and what the bank actually allocated to it. `paid_at` is what
  // closing sets, so a paid invoice that still shows a gap is one whose remainder was written off.
  const restOpen = Math.max(Math.abs(doc.amount_gross ?? 0) - matchedSum, 0);
  const restClosed = Boolean(doc.paid_at);

  return (
    <Section title={t("documents.detail.section.zahlungAbgleich")}>
      <PaymentRightNotice className="mb-3" />
      {/* ONE ROW: the state as a chip on the left, how much of the invoice it covers on the right.
          Both labels that used to sit in front of these are gone. "Abgleich-Status: Abgeglichen"
          and "Zugeordnet: 27,74 € von 27,74 €" each named the axis in front of a value that
          already said it -- and with the first label removed the chip was left orphaned on a line
          of its own above a second, unrelated-looking label/value row. The card's own title says
          which axis this is. */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <MatchingBadge status={status} />
        {/* Figures only once something is actually matched. An installment plan is only readable
            as a running total: 400 of 1.000, then 1.000 of 1.000. */}
        {matchedSum > 0 && (
          <span className="text-sm tabular-nums text-muted-foreground">
            {t("documents.detail.abgleich.vonSumme", {
              matched: formatEUR(matchedSum),
              total: formatEUR(Math.abs(doc.amount_gross ?? 0)),
            })}
            {status === "partial" &&
              ` · ${t("documents.detail.abgleich.restOffen", {
                rest: formatEUR(Math.max(Math.abs(doc.amount_gross ?? 0) - matchedSum, 0)),
              })}`}
          </span>
        )}
      </div>

      {/* WHAT IS LEFT, and the way to close it. Same judgement as on the payment side: a link
          allocates the smaller of the two amounts, so an invoice that disagrees with the payment
          keeps a remainder that nobody will ever settle. Closing it writes the difference off,
          marks the invoice paid and takes it out of the open items. The reason lands in the
          Verlauf, which is why the closed line points there rather than repeating it. */}
      {restOpen > 0.01 && matchedSum > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-base">
          <span>
            {restClosed
              ? t("bank.detail.closeRemainder.isWrittenOff")
              : t("bank.detail.closeRemainder.openInvoice", {
                  amount: formatEUR(restOpen),
                })}
          </span>
          {restClosed
            ? mayPay && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={reopenRemainder.isPending}
                  onClick={() =>
                    reopenRemainder.mutate(
                      { documentId: doc.id },
                      {
                        onSuccess: () => toast.success(t("bank.detail.closeRemainder.reopened")),
                        onError: (e) => toast.error(errorText(e)),
                      },
                    )
                  }
                >
                  {t("bank.detail.closeRemainder.reopen")}
                </Button>
              )
            : null}
          {!restClosed && (
            <CloseRemainderButton
              title={t("bank.detail.closeRemainder.titleInvoice")}
              description={t("bank.detail.closeRemainder.descInvoice")}
              actionLabel={t("bank.detail.closeRemainder.actionInvoice")}
              remainderLabel={formatEUR(restOpen)}
              disabledReason={mayPay ? null : noPaymentRight}
              onClose={async (reason) => {
                await closeRemainder.mutateAsync({ documentId: doc.id, reason });
              }}
            />
          )}
        </div>
      )}
      <Separator className="my-3" />
      {claimsPaid && hasOpenMatch && (
        <div className="mb-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-base text-sky-900">
          {t("documents.detail.abgleich.claimsPaidNudge")}
        </div>
      )}
      {matchesQ.isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : matches.length === 0 ? (
        <p className="text-base text-muted-foreground">{t("documents.detail.abgleich.empty")}</p>
      ) : (
        <ul className="space-y-3">
          {matches.map((m) => {
            const txn = m.bank_transactions ?? null;
            const open = (m.status === "candidate" || m.status === "auto") && !!txn;
            return (
              <li
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {txn ? (
                      <Link
                        to="/bank-transactions/$id"
                        params={{ id: txn.id }}
                        // Underlined at rest, not only on hover. It is the one thing on this card
                        // that navigates somewhere, and a hover-only underline means the reader has
                        // to already suspect it is a link before anything tells them it is.
                        className="truncate text-base font-medium text-foreground underline decoration-muted-foreground/50 underline-offset-4 transition-colors hover:text-brand-dark hover:decoration-brand"
                      >
                        {txn.counterparty_holder ?? t("documents.detail.abgleich.transaktion")}
                      </Link>
                    ) : (
                      <span className="text-base text-muted-foreground">
                        {t("documents.detail.abgleich.transaktion")}
                      </span>
                    )}
                    <MatchStatusBadge status={m.status} />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <span className="tabular-nums">{formatSignedEUR(txn?.amount)}</span>
                    {/* Only worth showing when the link carries less than the whole transaction,
                        i.e. a collective payment shared with other invoices. On a plain 1:1 match
                        the two are identical and repeating the number is just noise. */}
                    {txn != null &&
                      Math.abs(Math.abs(txn.amount) - Math.abs(m.amount_matched ?? 0)) > 0.01 && (
                        <span className="tabular-nums font-medium text-foreground">
                          {t("documents.detail.abgleich.davon", {
                            amount: formatEUR(m.amount_matched),
                          })}
                        </span>
                      )}
                    <span>{formatDate(txn?.booking_date)}</span>
                    {m.score != null && <span>· {Math.round(m.score * 100)} %</span>}
                  </div>
                </div>
                {open && txn && (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={rejectMatch.isPending}
                      onClick={() =>
                        rejectMatch.mutate(
                          { matchId: m.id, documentId: doc.id },
                          {
                            onSuccess: () =>
                              toast.success(t("documents.detail.toast.zuordnungAbgelehnt")),
                            onError: (e) =>
                              toast.error(
                                t("documents.detail.toast.fehlgeschlagen", {
                                  error: errorText(e),
                                }),
                              ),
                          },
                        )
                      }
                    >
                      {t("documents.detail.abgleich.ablehnen")}
                    </Button>
                    <Button
                      size="sm"
                      disabled={confirmMatch.isPending || !mayPay}
                      title={noPaymentRight}
                      onClick={() =>
                        confirmMatch.mutate(
                          { matchId: m.id, documentId: doc.id },
                          {
                            onSuccess: () => {
                              toast.success(t("documents.detail.toast.zuordnungBestaetigt"));
                              emitOnboardingEvent({
                                type: "bank_match_confirmed",
                                recordId: doc.id,
                              });
                            },
                            onError: (e) =>
                              toast.error(
                                t("documents.detail.toast.fehlgeschlagen", {
                                  error: errorText(e),
                                }),
                              ),
                          },
                        )
                      }
                    >
                      {t("documents.detail.abgleich.zuordnen")}
                    </Button>
                  </div>
                )}
                {m.status === "confirmed" && (
                  <UnlinkMatchButton
                    labels={unlinkLabels}
                    disabled={unlinkMatch.isPending || !mayPay}
                    onUnlink={async (reason) => {
                      await unlinkMatch.mutateAsync({
                        matchId: m.id,
                        documentId: doc.id,
                        reason: reason ?? undefined,
                        // Undoing a payment: the invoice goes back to In Prüfung and the move is
                        // recorded in the Workflow-Verlauf, same as any other backwards step.
                        walkBack: true,
                      });
                    }}
                  />
                )}
                <MatchScoreBreakdown reasons={m.match_reasons} score={m.score} />
              </li>
            );
          })}
        </ul>
      )}
      {onOpenZahlung && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-3 text-muted-foreground"
          onClick={onOpenZahlung}
        >
          {t("documents.detail.abgleich.zurZahlung")}
        </Button>
      )}
    </Section>
  );
}

// The detail lines of one history entry, one per changed field.
//
// Reads the pre-rendered `data.lines` written by the save, and falls back to the free-text `text`
// for everything that does not have them: notes, status changes, and the entries the database
// triggers write (rule application, bank matching). Never re-splits `text` on the separator, since
// a value can contain it (a business line reads "GB-01 · Vermietung").

const paintOneFrameBeforeContinuing = () =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

function Section({
  title,
  anchorId,
  tourId,
  hint,
  children,
  editable,
  editDisabled,
  editLabel,
  editIcon: EditIcon = Pencil,
  isEditing,
  saving,
  onEdit,
  onCancel,
  onSave,
  pointAtEdit,
}: {
  title: string;
  anchorId?: string;
  tourId?: string;
  hint?: string;
  children: React.ReactNode;
  // Optional per-section editing controls, rendered in the header.
  editable?: boolean;
  // Another section is open: this one can be edited, just not right now.
  editDisabled?: boolean;
  // What the button DOES, when "Bearbeiten" would be a lie. The supplier section's button does not
  // edit the supplier at all; it picks a different one, and calling that "Edit" invited people to
  // open it expecting to correct an IBAN.
  editLabel?: string;
  editIcon?: typeof Pencil;
  isEditing?: boolean;
  saving?: boolean;
  onEdit?: () => void;
  onCancel?: () => void;
  onSave?: () => void;
  pointAtEdit?: boolean;
}) {
  const { t } = useTranslation();
  const [activatingEdit, setActivatingEdit] = useState(false);
  const [activatingSave, setActivatingSave] = useState(false);

  async function handleEditClick() {
    setActivatingEdit(true);
    await paintOneFrameBeforeContinuing();
    onEdit?.();
    setActivatingEdit(false);
  }

  async function handleSaveClick() {
    setActivatingSave(true);
    await paintOneFrameBeforeContinuing();
    onSave?.();
    setActivatingSave(false);
  }

  return (
    <section
      id={anchorId}
      data-tour={tourId}
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border transition-shadow",
        anchorId && "scroll-mt-24",
        // Warm border and a tinted header band instead of grey-on-white. Every card on this screen
        // was the same white rectangle with a grey hairline and a grey heading, so a page carrying
        // eight of them read as a spreadsheet: nothing to catch the eye, and no way to tell one
        // card's start from the previous card's end at a glance. The brand tokens are the app's own
        // warm beige, so this adds temperature rather than a new colour.
        isEditing ? "border-brand shadow-sm ring-2 ring-brand/30" : "border-brand-soft/35",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-soft/25 bg-brand-wash/40 px-5 py-3">
        <h2 className="text-base font-semibold uppercase tracking-wide text-brand-dark">{title}</h2>
        <div className="flex shrink-0 items-center gap-2">
          {hint && !isEditing && <span className="text-xs text-muted-foreground">{hint}</span>}
          {editable &&
            (isEditing ? (
              <>
                <Button variant="ghost" size="sm" onClick={onCancel} className="h-8 gap-1.5">
                  <X className="size-3.5" /> {t("documents.detail.action.abbrechen")}
                </Button>
                <Button
                  size="sm"
                  onClick={() => void handleSaveClick()}
                  disabled={saving || activatingSave}
                  className="h-8 gap-1.5"
                >
                  {saving || activatingSave ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      {t("documents.detail.action.speichere")}
                    </>
                  ) : (
                    t("documents.detail.action.speichern")
                  )}
                </Button>
              </>
            ) : (
              <>
                {pointAtEdit && (
                  <ArrowRight aria-hidden className="practice-blink size-5 text-amber-500" />
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleEditClick()}
                  disabled={editDisabled || activatingEdit}
                  aria-label={editLabel ?? t("documents.detail.action.bearbeiten")}
                  title={
                    editDisabled
                      ? t("documents.detail.action.bearbeitenGesperrt")
                      : (editLabel ?? t("documents.detail.action.bearbeiten"))
                  }
                  className={cn("size-8 p-0", pointAtEdit && "bg-amber-100 ring-2 ring-amber-400")}
                >
                  {activatingEdit ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <EditIcon className="size-3.5" />
                  )}
                </Button>
              </>
            ))}
        </div>
      </div>
      <div className="flex-1 bg-card p-5">{children}</div>
    </section>
  );
}

// Ein Feld: read-only Anzeige ODER Input im Edit-Modus.
function Field({
  edit,
  label,
  value,
  formValue,
  onChange,
  confidence,
  source,
  copy,
  align = "left",
  strong,
  type = "text",
  badge,
  error,
  kind = "money",
  min,
}: {
  edit: boolean;
  label: string;
  value: string | null | undefined;
  formValue: string;
  onChange: (v: string) => void;
  confidence?: number;
  // Who decided this value. A confidence score belongs to a value the AI READ; once a person or a
  // rule has set it, that score is about text nobody is looking at any more, and an amber dot
  // beside a value somebody typed themselves reads as doubt about their own entry.
  source?: string | null;
  copy?: boolean;
  align?: "left" | "right";
  strong?: boolean;
  type?: "text" | "number" | "date";
  badge?: ReactNode;
  error?: string;
  kind?: AmountKind;
  min?: string;
}) {
  if (edit) {
    return (
      <div className="space-y-1">
        <div className="flex items-center gap-1.5">
          <span className="text-sm text-muted-foreground">{label}</span>
          {badge}
        </div>
        {/* Dates go through the shared picker, everything else stays a plain input. One date
            control for the whole app, rather than the browser's grey native one here and a
            styled one two screens over. */}
        {type === "date" ? (
          <DatePicker value={formValue} onChange={onChange} min={min || undefined} />
        ) : type === "number" ? (
          <AmountInput
            kind={kind}
            hideProblem
            value={formValue}
            onValueChange={onChange}
            className={cn(align === "right" && "text-right")}
          />
        ) : (
          <Input
            type={type}
            value={formValue}
            onChange={(e) => onChange(e.target.value)}
            className={cn(align === "right" && "text-right")}
          />
        )}
        <FieldErrorText text={error} />
      </div>
    );
  }
  return (
    <ReadField
      label={label}
      value={value}
      confidence={confidence}
      source={source}
      copy={copy}
      align={align}
      strong={strong}
      badge={badge}
    />
  );
}

// Provenance of one field: who decided this value. Rendered next to the label rather than next to
// the value, because it qualifies the field rather than being part of the data.
//
// Nothing is shown when the field is empty: "no value" needs no provenance, and a badge there
// would read as a claim about a decision nobody made.
function SourceBadge({
  source,
  hasValue,
}: {
  source: string | null | undefined;
  hasValue: boolean;
}) {
  const { t } = useTranslation();
  const key = fieldSourceKey(source, hasValue);
  if (key === "none") return null;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0 text-[11px] font-medium leading-4",
        SOURCE_META[key].cls,
      )}
      title={t(`documents.quelle.hint.${key}`)}
    >
      {t(`documents.quelle.${key}`)}
    </span>
  );
}

// Rule-conflict visibility (Briefing Screen 4: "if two rules match ... a clear priority is needed").
// The priority itself is resolved server-side (assignment_rule_specificity, migration 0025); this
// only makes the outcome visible — when more than one rule matches this receipt for this field, say
// so and name the one that actually wins, instead of the previous plain "a rule applies" text.
function RuleHint({
  documentId,
  target,
  humanOverride,
}: {
  documentId: string;
  target: RuleTarget;
  humanOverride: boolean;
}) {
  const { t } = useTranslation();
  const candidatesQ = useAssignmentRuleCandidates(documentId, target);
  const rulesQ = useAssignmentRules();
  const suppliersQ = useSuppliers();
  const propertiesQ = useProperties();
  const companiesQ = useCompanies();

  const candidates = candidatesQ.data ?? [];
  if (candidates.length === 0) return null;

  if (candidates.length === 1) {
    return (
      <p className="text-sm text-muted-foreground">
        {humanOverride
          ? t("documents.detail.regel.regelUeberstimmt")
          : t("documents.detail.regel.regelGreift")}
      </p>
    );
  }

  // More than one rule matches — name the winner instead of silently applying it. A short scope
  // label built from data already loaded elsewhere on this page (no extra queries beyond the
  // candidates RPC itself; React Query dedupes these against the same hooks used above).
  const winnerId = candidates.find((c) => c.is_winner)?.rule_id;
  const winner = rulesQ.data?.find((r) => r.id === winnerId);
  const scopeLabel = (r: AssignmentRule | undefined): string => {
    if (!r) return "—";
    const parts: string[] = [];
    if (r.supplier_id) {
      parts.push(
        suppliersQ.data?.find((l) => l.id === r.supplier_id)?.name ??
          t("assignmentRules.scope.lieferant"),
      );
    }
    if (r.property_id) {
      parts.push(
        propertiesQ.data?.find((o) => o.id === r.property_id)?.code ??
          t("assignmentRules.scope.property"),
      );
    }
    if (r.company_id) {
      parts.push(
        companiesQ.data?.find((g) => g.id === r.company_id)?.code ??
          t("assignmentRules.scope.company"),
      );
    }
    if (r.reference_pattern) parts.push(`"${r.reference_pattern}"`);
    return parts.join(" + ") || "—";
  };

  return (
    <p className="text-sm text-amber-700">
      {t(
        humanOverride
          ? "documents.detail.regel.konfliktUeberstimmt"
          : "documents.detail.regel.konfliktGreift",
        { count: candidates.length, winner: scopeLabel(winner) },
      )}
    </p>
  );
}

/**
 * The cost centre under the Objekt field: the number, or what is missing and where to fill it in.
 *
 * Nobody picks a cost centre on the invoice. It follows from the property and the company, so a gap
 * is a gap in the master data, and the line says which one and links to it instead of reading like
 * a field left empty here. Saskia read "Keine Kostenstelle hinterlegt" as something to choose on the
 * invoice (17.09.2026).
 */
function CostCentreHint({
  costCentre,
  propertyCode,
}: {
  costCentre: CostCentre;
  propertyCode: string | null;
}) {
  const { t } = useTranslation();
  if (costCentre.number != null) {
    return <>{t("documents.detail.field.kostenstelle", { nr: costCentre.number })}</>;
  }
  const linkClass = "ml-1 text-brand underline-offset-4 hover:underline";
  if (costCentre.overhead) {
    return (
      <>
        {t("documents.detail.field.kostenstelleGemeinkostenFehlt")}
        <Link to="/companies/$id" params={{ id: costCentre.companyId }} className={linkClass}>
          {t("documents.detail.field.kostenstelleBeiGesellschaft")}
        </Link>
      </>
    );
  }
  return (
    <>
      {costCentre.linked
        ? t("documents.detail.field.kostenstelleFehlt")
        : t("documents.detail.field.kostenstelleNichtZugeordnet")}
      {propertyCode && (
        <Link to="/properties/$code" params={{ code: propertyCode }} className={linkClass}>
          {costCentre.linked
            ? t("documents.detail.field.kostenstelleBeimObjekt")
            : t("documents.detail.field.kostenstelleZuordnen")}
        </Link>
      )}
    </>
  );
}

function ReadField({
  label,
  value,
  confidence,
  source,
  copy,
  align = "left",
  strong,
  badge,
  truncate,
  leerAls,
  sub,
}: {
  label: string;
  value: string | null | undefined;
  confidence?: number;
  // Who decided this value. A confidence score belongs to a value the AI READ; once a person or a
  // rule has set it, that score is about text nobody is looking at any more, and an amber dot
  // beside a value somebody typed themselves reads as doubt about their own entry.
  source?: string | null;
  copy?: boolean;
  align?: "left" | "right";
  strong?: boolean;
  // Sits next to the label, for provenance and similar per-field metadata.
  badge?: ReactNode;
  // What to render INSTEAD of an em dash when the value is empty -- used to say "none, decided"
  // rather than "nothing here".
  leerAls?: ReactNode;
  // For opaque identifiers: show one line, keep the whole value on hover and on the copy button.
  // A Gmail message id is ~120 characters of base64 that wrapped across three lines and pushed
  // everything beside it out of the card, to say something nobody reads -- they copy it.
  truncate?: boolean;
  // A quiet second line under the value, for something derived FROM it rather than another field
  // of its own -- the cost centre a property and company resolve to, say.
  sub?: ReactNode;
}) {
  const display = value && value !== "" ? value : leerAls ? leerAls : "—";
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        {confidence !== undefined && source !== "human" && source !== "rule" && (
          <ConfidenceDot score={confidence} />
        )}
        <span className="text-sm text-muted-foreground">{label}</span>
        {badge}
        {copy && value && <CopyButton value={value} label={label} className="size-5" />}
      </div>
      <div
        className={cn(
          "text-base text-foreground",
          align === "right" && "text-right tabular-nums",
          strong && "font-semibold",
          truncate && "truncate",
        )}
        title={truncate && value ? value : undefined}
      >
        {display}
      </div>
      {sub ? <div className="text-sm text-muted-foreground">{sub}</div> : null}
    </div>
  );
}

/**
 * The extraction as something a person reads, rather than as JSON.
 *
 * The point of it is `volltext`: JSON.stringify writes a whole OCR page as one line with literal
 * \n between the words, so the most useful field in the object is the least readable thing in it.
 * Here a multi-line string becomes multi-line text under its own key, and the braces, quotes and
 * commas that carry no meaning for a reader are gone.
 */
function readableText(value: unknown, depth = 0): string {
  const pad = "  ".repeat(depth);
  if (value == null) return `${pad}—`;
  if (Array.isArray(value)) {
    if (value.length === 0) return `${pad}—`;
    return value
      .map((v, i) =>
        v !== null && typeof v === "object"
          ? `${pad}${i + 1}.\n${readableText(v, depth + 1)}`
          : `${pad}${i + 1}. ${String(v)}`,
      )
      .join("\n");
  }
  if (typeof value === "object") {
    const rows: string[] = [];
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      const label = fieldLabel(key);
      if (v !== null && typeof v === "object") {
        rows.push(`${pad}${label}:`);
        rows.push(readableText(v, depth + 1));
      } else {
        const text = v == null || v === "" ? "—" : String(v);
        // A value with its own line breaks gets the room for them, under its key.
        if (text.includes("\n")) {
          rows.push(`${pad}${label}:`);
          rows.push(
            text
              .split("\n")
              .map((line) => `${pad}  ${line}`)
              .join("\n"),
          );
        } else {
          rows.push(`${pad}${label}: ${text}`);
        }
      }
    }
    return rows.join("\n");
  }
  return `${pad}${String(value)}`;
}

/** snake_case as words, so the reader view reads as labels rather than as column names. */
function fieldLabel(key: string): string {
  return key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/**
 * Everything that was read off this document, in a dialog you can search.
 *
 * It used to be a <details> holding a raw dump in a 24rem box, in the storage format, with a whole
 * OCR page written as one line. So the fullest record of the document was also the least readable
 * thing on the screen. Now it is rendered as labelled text, the dialog gives it room, and
 * find-as-you-type gives it a way in.
 */
function RawDataDialog({ extracted }: { extracted: object }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [match, setMatch] = useState(0);
  // One rendering, in words. The raw shape used to be offered next to it as a "JSON" toggle,
  // which is a question about the storage format on a screen whose reader is checking an invoice.
  const text = useMemo(() => readableText(extracted), [extracted]);
  const markRefs = useRef<(HTMLElement | null)[]>([]);

  // A search term is about one question. Reopening the dialog is a new question, and finding the
  // last one still typed in (with the view scrolled to its hit) reads as a stuck field.
  const close = (to: boolean) => {
    setOpen(to);
    if (!to) {
      setSearch("");
      setMatch(0);
    }
  };

  // Split the text on the query so every hit can be a <mark> of its own, which is what makes
  // "next match" possible at all. The query is escaped: somebody searching for "1.199,12" must not
  // have the dot treated as "any character", and an unescaped "(" would throw.
  const parts = useMemo(() => {
    const q = search.trim();
    if (!q) return [{ text, hit: false }];
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    const out: { text: string; hit: boolean }[] = [];
    let last = 0;
    for (const m of text.matchAll(re)) {
      if (m.index > last) out.push({ text: text.slice(last, m.index), hit: false });
      out.push({ text: m[0], hit: true });
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push({ text: text.slice(last), hit: false });
    return out;
  }, [text, search]);

  const count = parts.filter((p) => p.hit).length;
  useEffect(() => setMatch(0), [search]);
  useEffect(() => {
    markRefs.current[match]?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [match, parts]);

  const jump = (delta: number) => {
    if (count === 0) return;
    setMatch((i) => (i + delta + count) % count);
  };

  let hitIndex = -1;
  return (
    <>
      {/* A button, and it looks like one. Styled as a full-width search field it read as an input
          somebody could type into, and the first thing it did on click was open a dialog with the
          real field in it, so the typing went nowhere. */}
      <Button
        variant="outline"
        // Brand-tinted rather than the default grey outline. It is the last thing on the tab and
        // the only control on it, and in plain outline it read as a footer note under four cards
        // instead of as the way into everything the document holds.
        className="gap-2 border-brand-soft bg-brand-wash text-brand-dark hover:border-brand hover:bg-brand-tint hover:text-brand-dark"
        onClick={() => setOpen(true)}
      >
        <Search className="size-4" />
        {t("documents.detail.rohdatenShow")}
      </Button>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t("documents.detail.rohdaten.titel")}</DialogTitle>
            <DialogDescription>{t("documents.detail.rohdaten.hinweis")}</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("documents.detail.rohdaten.suchen")}
                className="pl-9"
                // Enter walks the hits, the way find-in-page does, so the keyboard alone is enough.
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    jump(e.shiftKey ? -1 : 1);
                  }
                }}
              />
            </div>
            {search.trim() !== "" && (
              <div className="flex shrink-0 items-center gap-1">
                <span className="tabular-nums text-sm text-muted-foreground">
                  {count === 0
                    ? t("documents.detail.rohdaten.keineTreffer")
                    : t("documents.detail.rohdaten.treffer", { n: match + 1, total: count })}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  disabled={count === 0}
                  onClick={() => jump(-1)}
                  aria-label={t("documents.detail.rohdaten.vorher")}
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  disabled={count === 0}
                  onClick={() => jump(1)}
                  aria-label={t("documents.detail.rohdaten.naechster")}
                >
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            )}
            <CopyButton value={text} label={t("documents.detail.rohdaten.titel")} />
          </div>
          <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">
            {parts.map((part, i) => {
              if (!part.hit) return <span key={i}>{part.text}</span>;
              hitIndex += 1;
              const active = hitIndex === match;
              const index = hitIndex;
              return (
                <mark
                  key={i}
                  ref={(el) => {
                    markRefs.current[index] = el;
                  }}
                  className={cn(
                    "rounded",
                    active ? "bg-brand text-white" : "bg-amber-200 text-amber-950",
                  )}
                >
                  {part.text}
                </mark>
              );
            })}
          </pre>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="mt-2 flex items-center justify-between first:mt-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums text-foreground">{value}</span>
    </div>
  );
}
