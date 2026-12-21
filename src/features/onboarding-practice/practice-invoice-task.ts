import type { OnboardingTask } from "@/kit/onboarding";

export const PRACTICE_INVOICE_TASK_ID = "process-an-invoice";

export const PRACTICE_INVOICE_SAMPLE_FILENAME = "sample-invoice.pdf";

// The checksum of public/seed/sample-invoice.pdf's bytes, unaffected by the filename a browser's
// own download manager gives a repeat download ("sample-invoice (2).pdf", "(3)", ...) when the
// learner uses the sample file's own download link more than once and then picks that file by
// hand. Preferred over a filename match for exactly that reason; see isPracticeSampleUpload below.
export const PRACTICE_INVOICE_SAMPLE_CHECKSUM_SHA256 =
  "f2d6490019e7316117f58d9e6d42ba61b29310ac540e333b46cbf10f4a9d0ed0";

// A name a browser's download manager gave a repeat download of the sample file, trimmed back to
// the real one it's a copy of. The checksum match already covers this; the filename fallback
// exists only for a caller with no checksum.
function withoutDownloadDuplicateSuffix(filename: string): string {
  return filename.replace(/ \(\d+\)(?=\.[^.]*$)/, "");
}

export function isPracticeSampleUpload(f: {
  filename: string;
  checksumSha256?: string | null;
}): boolean {
  if (f.checksumSha256) return f.checksumSha256 === PRACTICE_INVOICE_SAMPLE_CHECKSUM_SHA256;
  return withoutDownloadDuplicateSuffix(f.filename) === PRACTICE_INVOICE_SAMPLE_FILENAME;
}

export const PRACTICE_INVOICE = {
  issuer: "Vattenfall Energievertrieb GmbH",
  invoiceNumber: "RE-2026-0914",
  documentDate: "2026-09-14",
  dueDate: "2026-09-28",
  amountNet: 210.08,
  vatRate: 19,
  vatAmount: 39.92,
  correctAmountGross: 250.0,
  wronglyExtractedAmountGross: 240.0,
} as const;

export function practiceInvoiceAmountIsWrong(amountGross: number | null | undefined): boolean {
  if (amountGross == null) return false;
  return Math.round(amountGross * 100) !== Math.round(PRACTICE_INVOICE.correctAmountGross * 100);
}

export type PracticeTranslate = (key: string, options?: Record<string, unknown>) => string;

const INVOICE_DETAIL_PATH = "/incoming-invoices/{lastUploadedId}";

export function buildPracticeInvoiceTask(t: PracticeTranslate): OnboardingTask {
  const pageInvoices = t("onboarding.practice.pageInvoices");
  const pageInvoice = t("onboarding.practice.pageInvoice");
  return {
    id: PRACTICE_INVOICE_TASK_ID,
    title: t("onboarding.practice.taskTitle"),
    goal: t("onboarding.practice.taskGoal"),
    roles: ["preparer", "approver", "finalApprover", "payer"],
    steps: [
      {
        id: "upload",
        type: "upload",
        role: "preparer",
        instruction: t("onboarding.practice.uploadInstruction"),
        expectedOutcome: t("onboarding.practice.uploadOutcome"),
        target: "incoming-upload|incoming-upload-dropzone|incoming-upload-actions",
        placement: "bottom",
        path: "/incoming-invoices|/incoming-invoices/upload",
        pageLabel: pageInvoices,
        sampleFileUrl: `/seed/${PRACTICE_INVOICE_SAMPLE_FILENAME}`,
        sampleFileName: PRACTICE_INVOICE_SAMPLE_FILENAME,
        sampleFileDisplayName: t("onboarding.practice.sampleFileDisplayName"),
        sampleFileDropPath: "/incoming-invoices/upload",
        completionCondition: { eventType: "document_uploaded" },
      },
      {
        id: "open-invoice",
        type: "check",
        role: "preparer",
        instruction: t("onboarding.practice.openInstruction"),
        expectedOutcome: t("onboarding.practice.openOutcome"),
        target: "invoice-row-{lastUploadedId}",
        path: "/incoming-invoices",
        pageLabel: pageInvoices,
        completionCondition: { eventType: "document_opened", recordId: "{lastUploadedId}" },
      },
      {
        id: "correct-amount",
        type: "check",
        role: "preparer",
        instruction: t("onboarding.practice.amountInstruction"),
        expectedOutcome: t("onboarding.practice.amountOutcome"),
        target: "invoice-detail-amounts",
        path: INVOICE_DETAIL_PATH,
        pageLabel: pageInvoice,
        helpText: t("onboarding.practice.amountHelp"),
        completionCondition: {
          eventType: "document_updated",
          recordId: "{lastUploadedId}",
          data: { amount_gross: PRACTICE_INVOICE.correctAmountGross, amounts_add_up: true },
        },
        deviationQuestion: {
          prompt: t("onboarding.practice.amountDeviation"),
          allowFreeText: true,
        },
      },
      {
        id: "assign-company-and-property",
        type: "match",
        role: "preparer",
        instruction: t("onboarding.practice.companyPropertyInstruction"),
        expectedOutcome: t("onboarding.practice.companyPropertyOutcome"),
        target:
          "invoice-detail-company|invoice-detail-property|confirmation-card-confirm|invoice-assignment",
        placement: "right",
        path: INVOICE_DETAIL_PATH,
        pageLabel: pageInvoice,
        helpText: t("onboarding.practice.companyPropertyHelp"),
        targetInstructions: {
          "invoice-detail-company": t("onboarding.practice.companyInstruction"),
          "invoice-detail-property": t("onboarding.practice.propertyInstruction"),
          "confirmation-card-confirm": t("onboarding.practice.companyPropertyConfirmInstruction"),
          "invoice-assignment": t("onboarding.practice.companyPropertyConfirmInstruction"),
        },
        completionCondition: {
          eventType: "document_updated",
          recordId: "{lastUploadedId}",
          data: { company_code: "{demoCompanyCode}", property_code: "{demoPropertyCode}" },
        },
        deviationQuestion: {
          prompt: t("onboarding.practice.propertyDeviation"),
          allowFreeText: true,
        },
      },
      {
        id: "send-for-review",
        type: "confirm",
        role: "approver",
        instruction: t("onboarding.practice.reviewInstruction"),
        expectedOutcome: t("onboarding.practice.reviewOutcome"),
        target: "invoice-detail-header",
        clickTarget: "workflow-step-in_review",
        path: INVOICE_DETAIL_PATH,
        pageLabel: pageInvoice,
        completionCondition: {
          eventType: "document_status_changed",
          recordId: "{lastUploadedId}",
          data: { actionId: "send_for_review" },
        },
        deviationQuestion: {
          prompt: t("onboarding.practice.reviewDeviation"),
          allowFreeText: true,
        },
      },
      {
        id: "approve",
        type: "approve",
        role: "approver",
        instruction: t("onboarding.practice.approveInstruction"),
        expectedOutcome: t("onboarding.practice.approveOutcome"),
        target: "invoice-detail-header",
        clickTarget: "workflow-step-approved_first",
        path: INVOICE_DETAIL_PATH,
        pageLabel: pageInvoice,
        completionCondition: {
          eventType: "document_status_changed",
          recordId: "{lastUploadedId}",
          data: { actionId: "approve" },
        },
        deviationQuestion: {
          prompt: t("onboarding.practice.approveDeviation"),
          allowFreeText: true,
        },
      },
      {
        id: "final-approve",
        type: "approve",
        role: "finalApprover",
        instruction: t("onboarding.practice.finalApproveInstruction"),
        expectedOutcome: t("onboarding.practice.finalApproveOutcome"),
        target: "invoice-detail-header",
        clickTarget: "workflow-step-approved_final",
        path: INVOICE_DETAIL_PATH,
        pageLabel: pageInvoice,
        completionCondition: {
          eventType: "document_status_changed",
          recordId: "{lastUploadedId}",
          data: { nextStatus: "approved_final" },
        },
      },
      {
        id: "match-bank-payment",
        type: "match",
        role: "payer",
        instruction: t("onboarding.practice.bankInstruction"),
        expectedOutcome: t("onboarding.practice.bankOutcome"),
        target:
          "invoice-detail-payment-status|invoice-detail-tab-payment|invoice-detail-tabs-select",
        path: INVOICE_DETAIL_PATH,
        pageLabel: pageInvoice,
        helpText: t("onboarding.practice.bankHelp"),
        completionCondition: { eventType: "bank_match_confirmed", recordId: "{lastUploadedId}" },
      },
    ],
  };
}
