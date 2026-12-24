export const MASTER_DATA_REVIEW_DAYS = 180;

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export function needsMasterDataReview(
  reviewedAt: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (reviewedAt === undefined) return false;
  if (reviewedAt === null) return true;
  const ageInDays = (now.getTime() - new Date(reviewedAt).getTime()) / MILLISECONDS_PER_DAY;
  return ageInDays > MASTER_DATA_REVIEW_DAYS;
}

export function propertySelectColumns(base: string, optionalColumns: readonly string[]): string {
  return optionalColumns.length === 0 ? base : `${base}, ${optionalColumns.join(", ")}`;
}
