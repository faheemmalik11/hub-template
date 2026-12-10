import {
  DIMENSION_WEIGHT,
  type AssignmentRuleView,
  type DimensionKey,
  type AssignmentRuleQuery,
} from "../../adapters/assignment-rules.ts";

const REFERENCE_WEIGHT = 16;
const PINNED_WEIGHT = 32;

export function pinnedDimensions(
  rule: AssignmentRuleView,
  dimensions: DimensionKey[],
): DimensionKey[] {
  return dimensions.filter((key) => !!rule.scope[key]);
}

export function ruleSpecificity(rule: AssignmentRuleView, dimensions: DimensionKey[]): number {
  const pinned = pinnedDimensions(rule, dimensions);
  const hasReference = !!rule.referencePattern;
  const pinnedCount = pinned.length + (hasReference ? 1 : 0);
  const weightSum =
    pinned.reduce((sum, key) => sum + DIMENSION_WEIGHT[key], 0) +
    (hasReference ? REFERENCE_WEIGHT : 0);
  return PINNED_WEIGHT * pinnedCount + weightSum;
}

export function matchesQuery(
  rule: AssignmentRuleView,
  query: AssignmentRuleQuery,
  dimensions: DimensionKey[],
): boolean {
  if (!rule.isActive) return false;

  const scopeMatches = dimensions.every((key) => {
    const pinned = rule.scope[key];
    return !pinned || pinned === query.scope[key];
  });
  if (!scopeMatches) return false;

  if (rule.referencePattern) {
    return query.reference.toLowerCase().includes(rule.referencePattern.toLowerCase());
  }
  return true;
}

export function pickWinner(
  rules: AssignmentRuleView[],
  dimensions: DimensionKey[],
): AssignmentRuleView | null {
  let best: AssignmentRuleView | null = null;
  for (const rule of rules) {
    if (!best) {
      best = rule;
      continue;
    }
    const a = ruleSpecificity(rule, dimensions);
    const b = ruleSpecificity(best, dimensions);
    const wins = a > b || (a === b && rule.createdAt > best.createdAt);
    if (wins) best = rule;
  }
  return best;
}

export function orderRules(
  rules: AssignmentRuleView[],
  dimensions: DimensionKey[],
): AssignmentRuleView[] {
  return [...rules].sort((a, b) => {
    const byRank = ruleSpecificity(b, dimensions) - ruleSpecificity(a, dimensions);
    if (byRank !== 0) return byRank;
    return a.createdAt < b.createdAt ? 1 : -1;
  });
}

export type WinReason =
  | { kind: "catchAll" }
  | { kind: "dimensions"; dimensions: DimensionKey[]; hasReference: boolean }
  | { kind: "reference" };

export function winReason(winner: AssignmentRuleView, dimensions: DimensionKey[]): WinReason {
  const pinned = pinnedDimensions(winner, dimensions);
  if (pinned.length === 0 && !winner.referencePattern) return { kind: "catchAll" };
  if (pinned.length > 0) {
    return { kind: "dimensions", dimensions: pinned, hasReference: !!winner.referencePattern };
  }
  return { kind: "reference" };
}

export type LoseReason =
  { kind: "dimensions"; dimensions: DimensionKey[] } | { kind: "reference" } | { kind: "recency" };

export function loseReason(
  winner: AssignmentRuleView,
  loser: AssignmentRuleView,
  dimensions: DimensionKey[],
): LoseReason {
  const winnerPinned = new Set(pinnedDimensions(winner, dimensions));
  const loserPinned = new Set(pinnedDimensions(loser, dimensions));
  const extra = dimensions.filter((key) => winnerPinned.has(key) && !loserPinned.has(key));
  if (extra.length > 0) return { kind: "dimensions", dimensions: extra };
  if (winner.referencePattern && !loser.referencePattern) return { kind: "reference" };
  return { kind: "recency" };
}

export function findScopeTwin(
  rules: AssignmentRuleView[],
  candidate: {
    id?: string;
    scope: AssignmentRuleView["scope"];
    referencePattern: string | null;
  },
  dimensions: DimensionKey[],
): AssignmentRuleView | null {
  return (
    rules.find(
      (rule) =>
        rule.id !== candidate.id &&
        (rule.referencePattern ?? null) === (candidate.referencePattern ?? null) &&
        dimensions.every((key) => (rule.scope[key] ?? null) === (candidate.scope[key] ?? null)),
    ) ?? null
  );
}
