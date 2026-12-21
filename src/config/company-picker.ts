export const ALL_COMPANIES = "__all";
// An empty list is stored as "all companies", so "nothing ticked" needs its own value.
export const NO_COMPANY = "__none";

export function tickedCompanies(chosen: string[], companyIds: string[]): string[] {
  if (chosen.length === 0) return [ALL_COMPANIES, ...companyIds];
  return chosen.filter((value) => value !== NO_COMPANY);
}

export function nextChosenCompanies(
  chosen: string[],
  ticked: string[],
  companyIds: string[],
): string[] {
  const hadAll = chosen.length === 0;
  const hasAllTick = ticked.includes(ALL_COMPANIES);
  if (!hadAll && hasAllTick) return [];
  if (hadAll && !hasAllTick) return [NO_COMPANY];
  const ids = ticked.filter((value) => value !== ALL_COMPANIES);
  return ids.some((id) => companyIds.includes(id)) ? ids : [NO_COMPANY];
}
