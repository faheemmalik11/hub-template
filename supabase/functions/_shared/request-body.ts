const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BODY_CHARACTERS = 20_000;

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function readJsonObject(
  req: Request,
  maxCharacters = MAX_BODY_CHARACTERS,
): Promise<Record<string, unknown>> {
  const text = await req.text().catch(() => "");
  if (text.length > maxCharacters) throw new HttpError(413, "The request is too large.");
  if (text.length === 0) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function asUuid(value: unknown): string | null {
  return typeof value === "string" && UUID_PATTERN.test(value) ? value.toLowerCase() : null;
}

export function asBoundedText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= maxLength ? trimmed : null;
}

const IDENTIFIER_PATTERN = /^[A-Za-z0-9_-]+$/;

export function asIdentifier(value: unknown, maxLength: number): string | null {
  const text = typeof value === "number" && Number.isSafeInteger(value) ? String(value) : value;
  if (typeof text !== "string") return null;
  return text.length > 0 && text.length <= maxLength && IDENTIFIER_PATTERN.test(text) ? text : null;
}

export function asAmount(value: unknown, maxAmount: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value > 0 && value <= maxAmount ? value : null;
}

export function asHttpsUrl(value: unknown, maxLength = 2000): string | null {
  const text = asBoundedText(value, maxLength);
  if (text === null) return null;
  try {
    const url = new URL(text);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function asHttpsOrLocalOrigin(value: unknown): string | null {
  const text = asBoundedText(value, 300);
  if (text === null) return null;
  try {
    const url = new URL(text);
    const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol === "https:" || (isLocal && url.protocol === "http:")) return url.origin;
    return null;
  } catch {
    return null;
  }
}
