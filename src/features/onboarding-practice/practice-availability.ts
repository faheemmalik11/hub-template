import { PERMISSIONS, type PermissionKey } from "@/config/permissions";

export const PRACTICE_REQUIRED_KEYS: Record<string, readonly PermissionKey[]> = {
  "process-an-invoice": [PERMISSIONS.pageIncomingInvoices, PERMISSIONS.documentsWrite],
  "when-does-it-stop": [PERMISSIONS.pageIncomingInvoices, PERMISSIONS.pageSuppliers],
  "payment-file": [PERMISSIONS.pagePaymentFile, PERMISSIONS.paymentsWrite],
  "commission-deal": [PERMISSIONS.pageCommissionDeals, PERMISSIONS.dealsSubmit],
};

const PRACTICE_ID_BY_ROUTE: Record<string, string> = {
  "/onboarding-tour/process-an-invoice": "process-an-invoice",
  "/onboarding-tour/when-does-it-stop": "when-does-it-stop",
  "/onboarding-tour/payment-file": "payment-file",
  "/onboarding-tour/commission-deal": "commission-deal",
};

export function isPracticeAvailable(
  practiceId: string,
  can: (permission: PermissionKey) => boolean,
): boolean {
  const required = PRACTICE_REQUIRED_KEYS[practiceId];
  return required !== undefined && required.every((key) => can(key));
}

export function isPracticeRouteAvailable(
  route: string,
  can: (permission: PermissionKey) => boolean,
): boolean {
  const practiceId = PRACTICE_ID_BY_ROUTE[route];
  return practiceId === undefined || isPracticeAvailable(practiceId, can);
}
