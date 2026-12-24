import type { LexofficeCompanySettings, LexofficeSyncLogRow, LexofficeSyncResult } from "@/data";

export function latestRunByCompany(rows: LexofficeSyncLogRow[]): Map<string, LexofficeSyncLogRow> {
  const latest = new Map<string, LexofficeSyncLogRow>();
  for (const row of rows) {
    const current = latest.get(row.company_id);
    if (!current || row.created_at > current.created_at) latest.set(row.company_id, row);
  }
  return latest;
}

export function hasSavedKey(settings: LexofficeCompanySettings | undefined): boolean {
  return !!settings?.key_saved_at;
}

export function companiesReadyToSync(settings: LexofficeCompanySettings[]): string[] {
  return settings.filter((row) => row.is_enabled && hasSavedKey(row)).map((row) => row.company_id);
}

export function summarizeSyncResults(results: LexofficeSyncResult[]) {
  const failed = results.filter((result) => result.status === "error");
  const succeeded = results.filter((result) => result.status === "success");
  return {
    invoices: succeeded.reduce((sum, result) => sum + result.invoicesSynced, 0),
    customers: succeeded.reduce((sum, result) => sum + result.customersSynced, 0),
    failedCount: failed.length,
    firstError: failed[0]?.error ?? null,
    isEmpty: results.length === 0,
  };
}
