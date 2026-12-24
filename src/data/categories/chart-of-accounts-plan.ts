export type ChartDirection = "incoming" | "outgoing";

export interface ChartAccountInput {
  account_number: string;
  account_name?: string | null;
  category_id: string;
  direction: ChartDirection;
  note?: string | null;
}

export interface ExistingChartAccount {
  id: string;
  account_number: string;
  direction: ChartDirection;
}

export interface ChartImportPlan {
  inserts: ChartAccountInput[];
  updates: { id: string; row: ChartAccountInput }[];
}

const chartAccountKey = (row: { account_number: string; direction: ChartDirection }) =>
  `${row.direction}|${row.account_number}`;

export function planChartImport(
  existing: ExistingChartAccount[],
  incoming: ChartAccountInput[],
): ChartImportPlan {
  const lastRowPerKey = new Map<string, ChartAccountInput>();
  for (const row of incoming) {
    const account_number = row.account_number.trim();
    if (account_number)
      lastRowPerKey.set(chartAccountKey({ ...row, account_number }), { ...row, account_number });
  }
  const existingIdByKey = new Map(existing.map((row) => [chartAccountKey(row), row.id]));
  const plan: ChartImportPlan = { inserts: [], updates: [] };
  for (const [key, row] of lastRowPerKey) {
    const id = existingIdByKey.get(key);
    if (id) plan.updates.push({ id, row });
    else plan.inserts.push(row);
  }
  return plan;
}

export interface ExistingCategoryAccount {
  id: string;
  category_id: string;
  direction: ChartDirection;
}

const categoryDirectionKey = (row: { category_id: string; direction: ChartDirection }) =>
  `${row.direction}|${row.category_id}`;

export function planCategoryImport(
  existing: ExistingCategoryAccount[],
  incoming: ChartAccountInput[],
): ChartImportPlan {
  const lastRowPerKey = new Map<string, ChartAccountInput>();
  for (const row of incoming) lastRowPerKey.set(categoryDirectionKey(row), row);
  const existingIdByKey = new Map(existing.map((row) => [categoryDirectionKey(row), row.id]));
  const plan: ChartImportPlan = { inserts: [], updates: [] };
  for (const [key, row] of lastRowPerKey) {
    const id = existingIdByKey.get(key);
    if (id) plan.updates.push({ id, row });
    else plan.inserts.push(row);
  }
  return plan;
}

export function chartAccountsSearchFilter(search: string, categoryIds: string[]): string | null {
  const term = search.trim().replace(/["\\]/g, "");
  if (!term) return null;
  const pattern = `"%${term}%"`;
  const parts = [
    `account_number.ilike.${pattern}`,
    `account_name.ilike.${pattern}`,
    `note.ilike.${pattern}`,
  ];
  if (categoryIds.length > 0) parts.push(`category_id.in.(${categoryIds.join(",")})`);
  return parts.join(",");
}

export class DuplicateChartAccountError extends Error {
  accountNumber: string;

  constructor(accountNumber: string) {
    super(`Account ${accountNumber} is already mapped for this company and year.`);
    this.accountNumber = accountNumber;
  }
}

export class ChartImportYearError extends Error {
  fiscalYear: number;
  reason: unknown;

  constructor(fiscalYear: number, reason: unknown) {
    super(`Import failed for ${fiscalYear}.`);
    this.fiscalYear = fiscalYear;
    this.reason = reason;
  }
}
