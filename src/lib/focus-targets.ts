export const FOCUS_ROWS = "rows";
const SINCE_PREFIX = "since:";

export function focusSince(timestamp: string): string {
  return `${SINCE_PREFIX}${timestamp}`;
}

export function focusSelector(focus: string): string {
  if (focus === FOCUS_ROWS || focus.startsWith(SINCE_PREFIX)) return "[data-focus-row]";
  return focus
    .split(",")
    .filter(Boolean)
    .map((name) => `[data-focus="${name.replace(/["\\]/g, "")}"]`)
    .join(",");
}

export function isFocusMatch(focus: string, createdAt: string | undefined): boolean {
  if (!focus.startsWith(SINCE_PREFIX)) return true;
  if (!createdAt) return false;
  return Date.parse(createdAt) > Date.parse(focus.slice(SINCE_PREFIX.length));
}

export function linkFromPath(path: string): { to: string; search?: Record<string, string> } {
  const [to, query] = path.split("?", 2);
  if (!query) return { to };
  return { to, search: Object.fromEntries(new URLSearchParams(query)) };
}

export function idsFromParam(value: unknown): string[] | undefined {
  if (typeof value !== "string") return undefined;
  const ids = value.split(",").filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  return ids.length ? ids : undefined;
}
