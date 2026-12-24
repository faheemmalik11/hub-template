export const PERMISSION_GROUPS = [
  {
    id: "basics",
    keys: [
      "page.overview",
      "overview.run_now_button",
      "page.profile",
      "page.onboarding_tour",
      "page.notifications",
    ],
  },
  {
    id: "invoicesView",
    keys: [
      "documents.read",
      "page.incoming_invoices",
      "page.outgoing_invoices",
      "page.document_sources",
      "documents.voice_search",
    ],
  },
  {
    id: "invoicesEdit",
    keys: [
      "documents.write",
      "page.manual_bookings",
      "outgoing_invoices.upload",
      "outgoing_invoices.accounting_check",
      "outgoing_invoices.sharepoint_filing",
      "outgoing_invoices.simple_list",
      "outgoing_invoices.lexoffice_tab",
      "outgoing_invoices.create_draft",
      "documents.sharepoint_filing",
      "documents.property_assignment",
      "documents.voice_dictation",
      "lexoffice.sync",
      "lexoffice.document_sync",
      "lexoffice.invoice_file_fetch",
    ],
  },
  {
    id: "invoicesApprove",
    keys: ["invoices.approve", "invoices.approve_final", "invoices.override_workflow"],
  },
  {
    id: "commissionsOwn",
    keys: [
      "page.commission_deals",
      "page.broker_bonuses",
      "deals.submit",
      "deals.report",
      "deals.commission_read",
      "bonuses.submit",
      "bonuses.suggest",
      "bonuses.suggest_referrer",
    ],
  },
  {
    id: "commissionsAll",
    keys: [
      "deals.report_all",
      "deals.from_crm",
      "bonuses.read",
      "bonuses.review",
      "donations.manage",
      "reports.revenue_read",
      "page.unmaintained_fields",
      "propstack.unmaintained_fields",
      "propstack.payment_due_date_sync",
      "propstack.deal_values_sync",
    ],
  },
  {
    id: "masterData",
    keys: [
      "master_data.read",
      "master_data.write",
      "page.suppliers",
      "page.customers",
      "page.companies",
      "page.properties",
      "page.categories",
      "categories.chart_of_accounts_tab",
      "page.business_lines",
      "properties.crm_sync",
    ],
  },
  {
    id: "banking",
    keys: [
      "bank.read",
      "bank.write",
      "page.open_items",
      "page.bank_transactions",
      "page.bank_accounts",
      "page.bank_connections",
      "page.open_item_whitelist",
      "page.bank_settings",
      "page.payment_file",
    ],
  },
  {
    id: "payments",
    keys: ["payments.write"],
  },
  {
    id: "reports",
    keys: [
      "page.reports",
      "reports.unmatched_receipts_warning",
      "reports.result_subtotal_cards",
      "reports.materials_single_line",
      "reports.neutral_area_table",
      "page.handover",
      "page.data_export",
      "page.tax_reserve",
    ],
  },
  {
    id: "settings",
    keys: [
      "settings.manage",
      "rules.write",
      "page.assignment_rules",
      "page.approval_rules",
      "page.exclusion_rules",
      "page.vat_rules",
      "page.account_mapping",
      "page.file_naming",
      "page.invoice_settings",
      "page.onboarding",
      "page.confidence_thresholds",
      "page.document_types",
      "page.document_intake_log",
      "sources.sharepoint",
      "sources.dropbox",
      "sources.filing_destination",
      "lexoffice.webhook",
      "lexoffice.company_keys",
    ],
  },
  {
    id: "team",
    keys: ["page.team", "users.read", "page.activity_log", "page.trash"],
  },
] as const;

export interface PermissionGroup {
  id: string;
  keys: string[];
}

export type GroupState = "all" | "some" | "none";

const isAreaKey = (key: string) => key.startsWith("module.");

export function groupPermissions(liveKeys: string[]): PermissionGroup[] {
  const live = new Set(liveKeys.filter((key) => !isAreaKey(key)));
  const known = new Set<string>(PERMISSION_GROUPS.flatMap((group) => [...group.keys]));
  const grouped = PERMISSION_GROUPS.map((group) => ({
    id: group.id as string,
    keys: group.keys.filter((key) => live.has(key)) as string[],
  }));
  const ungrouped = [...live]
    .filter((key) => !known.has(key))
    .map((key) => ({ id: key, keys: [key] }));
  return [...grouped, ...ungrouped].filter((group) => group.keys.length > 0);
}

export function groupState(keys: string[], held: ReadonlySet<string>): GroupState {
  const count = keys.filter((key) => held.has(key)).length;
  if (count === 0) return "none";
  return count === keys.length ? "all" : "some";
}
