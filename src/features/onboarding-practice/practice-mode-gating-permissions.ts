import { PERMISSIONS, type PermissionKey } from "@/config/permissions";

export const PRACTICE_MODE_GATING_PERMISSIONS: readonly PermissionKey[] = [
  PERMISSIONS.pagePaymentFile,
  PERMISSIONS.invoicesApprove,
  PERMISSIONS.invoicesApproveFinal,
  // Gates usePaymentRight()'s mayPay, the "payer" stand-in in practice-invoice-task.ts.
  PERMISSIONS.paymentsWrite,
  // Gates seesCommission in commission-deals/$id.tsx, the "commissionViewer" stand-in.
  PERMISSIONS.dealsCommissionRead,
  // Gated outside this directory, in src/routes/commission-deals/index.tsx and $id.tsx — the real "New deal" gate practice exercise 3 depends on.
  PERMISSIONS.dealsSubmit,
];
