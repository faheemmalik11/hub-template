export type NumberLocale = "de" | "en";

let activeLocale: NumberLocale = "de";

export function setNumberLocale(locale: NumberLocale): void {
  activeLocale = locale;
}

export function currentNumberLocale(): NumberLocale {
  return activeLocale;
}

export function formatDecimalInput(
  value: number | string | null | undefined,
  maxDecimals = 3,
): string {
  if (value === null || value === undefined || value === "") return "";
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return "";
  return parsed.toLocaleString(activeLocale === "en" ? "en-US" : "de-DE", {
    useGrouping: false,
    maximumFractionDigits: maxDecimals,
  });
}

const CENT_TOLERANCE = 1e-6;

export function hasAtMostDecimals(value: number, places: number): boolean {
  const scaled = value * 10 ** places;
  const tolerance = Math.max(CENT_TOLERANCE, Math.abs(scaled) * Number.EPSILON * 4);
  return Math.abs(scaled - Math.round(scaled)) <= tolerance;
}

export function hasAtMostTwoDecimals(value: number): boolean {
  return hasAtMostDecimals(value, 2);
}

export function sanitizeDecimalText(raw: string): string {
  let cleaned = "";
  for (const character of raw) {
    if (/[0-9.,]/.test(character) || (character === "-" && cleaned === "")) cleaned += character;
  }
  return cleaned;
}

export function sanitizeDigitsText(raw: string): string {
  return raw.replace(/[^0-9]/g, "");
}

export function dropsNumberSeparator(raw: string): boolean {
  return /[.,\-\u2212]/.test(raw);
}

type TextEdit = { text: string; caret: number };

function editKeepingCaret(
  raw: string,
  caret: number,
  sanitize: (text: string) => string,
): TextEdit {
  const text = sanitize(raw);
  const keptBeforeCaret = sanitize(raw.slice(0, caret)).length;
  return { text, caret: Math.min(keptBeforeCaret, text.length) };
}

export function sanitizeDecimalEdit(raw: string, caret: number): TextEdit {
  return editKeepingCaret(raw, caret, sanitizeDecimalText);
}

export function sanitizeDigitsEdit(raw: string, caret: number): TextEdit {
  return editKeepingCaret(raw, caret, sanitizeDigitsText);
}

function occurrences(text: string, character: string): number {
  return text.split(character).length - 1;
}

function isGroupedByThousands(text: string, separator: string): boolean {
  const escaped = separator === "." ? "\\." : separator;
  return new RegExp(`^[0-9]{1,3}(?:${escaped}[0-9]{3})+$`).test(text);
}

function groupSeparatorFor(locale: NumberLocale): "." | "," {
  return locale === "de" ? "." : ",";
}

function unsignedBody(text: string): string {
  const trimmed = text.trim();
  return trimmed.startsWith("-") ? trimmed.slice(1) : trimmed;
}

export function isAmbiguousThousands(text: string, locale: NumberLocale = activeLocale): boolean {
  const separator = groupSeparatorFor(locale);
  const escaped = separator === "." ? "\\." : separator;
  return new RegExp(`^[1-9][0-9]{0,2}${escaped}[0-9]{3}$`).test(unsignedBody(text));
}

function parseNumberText(
  input: string,
  separatorIsAlwaysDecimal: boolean,
  locale: NumberLocale,
): number | null {
  const trimmed = input.trim();
  if (trimmed === "") return null;
  const sign = trimmed.startsWith("-") ? -1 : 1;
  const body = unsignedBody(trimmed);
  if (!/^[0-9.,]+$/.test(body) || !/[0-9]/.test(body)) return Number.NaN;

  const commas = occurrences(body, ",");
  const dots = occurrences(body, ".");
  let integerPart: string;
  let fraction = "";

  if (commas > 0 && dots > 0) {
    const decimalSeparator = body.lastIndexOf(",") > body.lastIndexOf(".") ? "," : ".";
    const groupSeparator = decimalSeparator === "," ? "." : ",";
    if (occurrences(body, decimalSeparator) !== 1) return Number.NaN;
    const decimalIndex = body.lastIndexOf(decimalSeparator);
    const integerText = body.slice(0, decimalIndex);
    fraction = body.slice(decimalIndex + 1);
    if (!isGroupedByThousands(integerText, groupSeparator)) return Number.NaN;
    integerPart = integerText.split(groupSeparator).join("");
  } else if (commas + dots === 0) {
    integerPart = body;
  } else {
    const separator = commas > 0 ? "," : ".";
    const readAsThousands = !separatorIsAlwaysDecimal && isAmbiguousThousands(body, locale);
    if (readAsThousands) {
      integerPart = body.replace(separator, "");
    } else if (commas + dots === 1) {
      [integerPart, fraction] = body.split(separator);
    } else {
      if (!isGroupedByThousands(body, separator)) return Number.NaN;
      integerPart = body.split(separator).join("");
    }
  }

  const value = Number(`${integerPart || "0"}.${fraction || "0"}`);
  return Number.isFinite(value) ? sign * value : Number.NaN;
}

export function parseDecimalText(
  input: string,
  locale: NumberLocale = activeLocale,
): number | null {
  return parseNumberText(input, false, locale);
}

export function parsePercentText(
  input: string,
  locale: NumberLocale = activeLocale,
): number | null {
  return parseNumberText(input, true, locale);
}
