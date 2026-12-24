import type { CostAnalysisCategory } from "../../lib/data/types.ts";

export function shouldShowCategoryTypeColumn(
  categories: ReadonlyArray<Pick<CostAnalysisCategory, "direction">>,
): boolean {
  return new Set(categories.map((category) => category.direction)).size > 1;
}
