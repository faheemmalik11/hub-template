/**
 * Every screen this Hub has: where it lives, what it is called, and which feature key decides
 * whether it exists for this client.
 *
 * ONE DECLARATION. The sidebar reads this, the breadcrumb reads this, and the single route guard
 * reads this to turn a path into a feature key. A page added without an entry here is a page with
 * no menu item and no guard, which is the failure the old arrangement made easy.
 *
 * Paths are English, like every other identifier here. Each German path this template used to
 * carry is still served, as a redirect route under its old name, so a client merging this keeps
 * their bookmarks.
 */
import { PERMISSIONS } from "@/config/permissions";

export type RouteEntry = {
  /** The URL. */
  path: string;
  /** The i18n key for its name, so the label is never typed at a call site. */
  labelKey: string;
  /** The catalogue key: a role may hold it, and a client may switch it off. */
  key: string;
  /** Which menu group it belongs under. */
  module: string;
};

export const ROUTES: RouteEntry[] = [
  {
    path: "/",
    labelKey: "nav.overview",
    key: PERMISSIONS.pageOverview,
    module: PERMISSIONS.moduleOverview,
  },
  {
    path: "/profile",
    labelKey: "nav.myProfile",
    key: PERMISSIONS.pageProfile,
    module: PERMISSIONS.moduleOverview,
  },

  {
    path: "/incoming-invoices",
    labelKey: "nav.incomingInvoices",
    key: PERMISSIONS.pageIncomingInvoices,
    module: PERMISSIONS.moduleInvoices,
  },
  {
    path: "/outgoing-invoices",
    labelKey: "nav.outgoingInvoices",
    key: PERMISSIONS.pageOutgoingInvoices,
    module: PERMISSIONS.moduleInvoices,
  },
  {
    path: "/commission-deals",
    labelKey: "nav.commissionDeals",
    key: PERMISSIONS.pageCommissionDeals,
    module: PERMISSIONS.moduleInvoices,
  },
  {
    path: "/broker-bonuses",
    labelKey: "nav.brokerBonuses",
    key: PERMISSIONS.pageBrokerBonuses,
    module: PERMISSIONS.moduleInvoices,
  },
  {
    path: "/manual-bookings",
    labelKey: "nav.manualBookings",
    key: PERMISSIONS.pageManualBookings,
    module: PERMISSIONS.moduleInvoices,
  },
  {
    path: "/file-naming",
    labelKey: "nav.fileNaming",
    key: PERMISSIONS.pageFileNaming,
    module: PERMISSIONS.moduleInvoices,
  },
  {
    path: "/invoice-settings",
    labelKey: "nav.invoiceSettings",
    key: PERMISSIONS.pageInvoiceSettings,
    module: PERMISSIONS.moduleInvoices,
  },
  {
    path: "/inbox",
    labelKey: "nav.documentSources",
    key: PERMISSIONS.pageDocumentSources,
    module: PERMISSIONS.moduleInvoices,
  },

  {
    path: "/bank-accounts",
    labelKey: "nav.bankAccounts",
    key: PERMISSIONS.pageBankAccounts,
    module: PERMISSIONS.modulePayments,
  },
  {
    path: "/bank-transactions",
    labelKey: "nav.bankTransactions",
    key: PERMISSIONS.pageBankTransactions,
    module: PERMISSIONS.modulePayments,
  },
  {
    path: "/open-items",
    labelKey: "nav.openItems",
    key: PERMISSIONS.pageOpenItems,
    module: PERMISSIONS.modulePayments,
  },
  {
    path: "/opos-whitelist",
    labelKey: "nav.oposWhitelist",
    key: PERMISSIONS.pageOpenItemWhitelist,
    module: PERMISSIONS.modulePayments,
  },
  {
    path: "/bank-settings",
    labelKey: "nav.bankSettings",
    key: PERMISSIONS.pageBankSettings,
    module: PERMISSIONS.modulePayments,
  },
  {
    path: "/payment-file",
    labelKey: "nav.paymentFile",
    key: PERMISSIONS.pagePaymentFile,
    module: PERMISSIONS.modulePayments,
  },

  {
    path: "/suppliers",
    labelKey: "nav.suppliers",
    key: PERMISSIONS.pageSuppliers,
    module: PERMISSIONS.moduleMasterData,
  },
  {
    path: "/customers",
    labelKey: "nav.customers",
    key: PERMISSIONS.pageCustomers,
    module: PERMISSIONS.moduleMasterData,
  },
  {
    path: "/companies",
    labelKey: "nav.companies",
    key: PERMISSIONS.pageCompanies,
    module: PERMISSIONS.moduleMasterData,
  },
  {
    path: "/properties",
    labelKey: "nav.properties",
    key: PERMISSIONS.pageProperties,
    module: PERMISSIONS.moduleMasterData,
  },
  {
    path: "/categories",
    labelKey: "nav.categories",
    key: PERMISSIONS.pageCategories,
    module: PERMISSIONS.moduleMasterData,
  },
  {
    path: "/business-lines",
    labelKey: "nav.businessLines",
    key: PERMISSIONS.pageBusinessLines,
    module: PERMISSIONS.moduleMasterData,
  },
  {
    path: "/account-mapping",
    labelKey: "nav.accountMapping",
    key: PERMISSIONS.pageAccountMapping,
    module: PERMISSIONS.moduleMasterData,
  },

  {
    path: "/assignment-rules",
    labelKey: "nav.assignmentRules",
    key: PERMISSIONS.pageAssignmentRules,
    module: PERMISSIONS.moduleRules,
  },
  {
    path: "/approval-rules",
    labelKey: "nav.approvalRules",
    key: PERMISSIONS.pageApprovalRules,
    module: PERMISSIONS.moduleRules,
  },
  {
    path: "/exclusion-rules",
    labelKey: "nav.exclusionRules",
    key: PERMISSIONS.pageExclusionRules,
    module: PERMISSIONS.moduleRules,
  },

  {
    path: "/vat-rules",
    labelKey: "nav.vatRules",
    key: PERMISSIONS.pageVatRules,
    module: PERMISSIONS.moduleTaxes,
  },
  {
    path: "/vat-reserve",
    labelKey: "nav.vatReserve",
    key: PERMISSIONS.pageTaxReserve,
    module: PERMISSIONS.moduleTaxes,
  },
  {
    path: "/datev-handover",
    labelKey: "nav.datevHandover",
    key: PERMISSIONS.pageHandover,
    module: PERMISSIONS.moduleTaxes,
  },

  {
    path: "/reports",
    labelKey: "nav.costAnalysis",
    key: PERMISSIONS.pageReports,
    module: PERMISSIONS.moduleReports,
  },

  {
    path: "/team",
    labelKey: "nav.team",
    key: PERMISSIONS.pageTeam,
    module: PERMISSIONS.moduleAdmin,
  },
  {
    path: "/onboarding",
    labelKey: "nav.onboarding",
    key: PERMISSIONS.pageOnboarding,
    module: PERMISSIONS.moduleAdmin,
  },
  {
    path: "/onboarding-tour",
    labelKey: "nav.onboardingTour",
    key: PERMISSIONS.pageOnboardingTour,
    module: PERMISSIONS.moduleAdmin,
  },
  {
    path: "/notifications",
    labelKey: "nav.notifications",
    key: PERMISSIONS.pageNotifications,
    module: PERMISSIONS.moduleAdmin,
  },
  {
    path: "/activity-log",
    labelKey: "nav.log",
    key: PERMISSIONS.pageActivityLog,
    module: PERMISSIONS.moduleAdmin,
  },
  {
    path: "/trash",
    labelKey: "nav.trash",
    key: PERMISSIONS.pageTrash,
    module: PERMISSIONS.moduleAdmin,
  },
  {
    path: "/export",
    labelKey: "nav.dataExport",
    key: PERMISSIONS.pageDataExport,
    module: PERMISSIONS.moduleAdmin,
  },
  {
    path: "/confidence-thresholds",
    labelKey: "nav.confidenceThresholds",
    key: PERMISSIONS.pageConfidenceThresholds,
    module: PERMISSIONS.moduleAdmin,
  },
  {
    path: "/document-types",
    labelKey: "nav.documentTypes",
    key: PERMISSIONS.pageDocumentTypes,
    module: PERMISSIONS.moduleMasterData,
  },
  {
    path: "/document-intake-log",
    labelKey: "nav.documentIntakeLog",
    key: PERMISSIONS.pageDocumentIntakeLog,
    module: PERMISSIONS.moduleInvoices,
  },
];

/**
 * The feature key for a path, for the one guard that stands between every route and its screen.
 * Longest match wins, so /eingangsrechnungen/upload is still the incoming invoices page.
 */
export function featureKeyForPath(pathname: string): string | null {
  let best: RouteEntry | null = null;
  for (const route of ROUTES) {
    const matches = route.path === "/" ? pathname === "/" : pathname.startsWith(route.path);
    if (matches && (!best || route.path.length > best.path.length)) best = route;
  }
  return best?.key ?? null;
}

/**
 * Where a person lands when the overview is not theirs, which is the case for a role that was not
 * given it: the pages a role like that is most likely to work in come first, then whatever else
 * they may open.
 */
const LANDING_ORDER = ["/properties", "/commission-deals", "/broker-bonuses", "/profile"];

export function firstAllowedPath(can: (key: string) => boolean): string {
  const open = (path: string) => {
    const route = ROUTES.find((entry) => entry.path === path);
    return !!route && can(route.key);
  };
  if (open("/")) return "/";
  return (
    LANDING_ORDER.find(open) ??
    ROUTES.find((entry) => entry.path !== "/" && can(entry.key))?.path ??
    "/"
  );
}
