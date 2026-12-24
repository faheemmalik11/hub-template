import { parseDecimalText } from "@/lib/data/decimal-input";
import type { LexofficeDraftLineItem } from "@/data";

export const VAT_RATES = [0, 7, 19];
export const DEFAULT_VAT_RATE = 19;
export const DEFAULT_PAYMENT_TERM_DAYS = 14;
export const MAX_PAYMENT_TERM_DAYS = 365;
export const MAX_DESCRIPTION_LENGTH = 255;
export const MAX_UNIT_LENGTH = 20;
export const MAX_QUANTITY_LENGTH = 10;
export const MAX_AMOUNT_LENGTH = 14;

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export interface DraftLine {
  key: number;
  description: string;
  quantity: string;
  unitName: string;
  unitPriceNet: string;
  vatRate: number;
}

export interface DraftHeader {
  companyId: string;
  customerId: string;
  voucherDate: string;
  paymentTermDays: string;
}

export type HeaderField = keyof DraftHeader;
export type LineField = "description" | "quantity" | "unitPriceNet";
export type HeaderErrors = Partial<Record<HeaderField, true>>;
export type LineErrors = Partial<Record<LineField, true>>;

export function emptyLine(key: number, defaultUnit: string): DraftLine {
  return {
    key,
    description: "",
    quantity: "1",
    unitName: defaultUnit,
    unitPriceNet: "",
    vatRate: DEFAULT_VAT_RATE,
  };
}

function keepDecimalCharacters(raw: string): string {
  const [integerPart, ...rest] = raw.replace(/[^0-9.,]/g, "").split(",");
  return rest.length === 0 ? integerPart : `${integerPart},${rest.join("").replace(/,/g, "")}`;
}

export function sanitizeQuantityInput(raw: string): string {
  return keepDecimalCharacters(raw);
}

export function sanitizeAmountInput(raw: string): string {
  const isNegative = raw.trimStart().startsWith("-");
  return `${isNegative ? "-" : ""}${keepDecimalCharacters(raw)}`;
}

export function parseNumberField(text: string): number {
  if (!/\d/.test(text)) return NaN;
  return parseDecimalText(text) ?? NaN;
}

export function paymentTermDaysFrom(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const days = Number(trimmed);
  return Number.isInteger(days) && days >= 0 && days <= MAX_PAYMENT_TERM_DAYS ? days : NaN;
}

export function invalidHeaderFields(header: DraftHeader): HeaderErrors {
  const errors: HeaderErrors = {};
  if (header.companyId === "") errors.companyId = true;
  if (header.customerId === "") errors.customerId = true;
  if (!ISO_DATE_PATTERN.test(header.voucherDate)) errors.voucherDate = true;
  if (Number.isNaN(paymentTermDaysFrom(header.paymentTermDays))) errors.paymentTermDays = true;
  return errors;
}

export function invalidLineFields(line: DraftLine): LineErrors {
  const errors: LineErrors = {};
  const quantity = parseNumberField(line.quantity);
  if (line.description.trim() === "") errors.description = true;
  if (Number.isNaN(quantity) || quantity <= 0) errors.quantity = true;
  if (Number.isNaN(parseNumberField(line.unitPriceNet))) errors.unitPriceNet = true;
  return errors;
}

export function isCompleteLine(line: DraftLine): boolean {
  return Object.keys(invalidLineFields(line)).length === 0;
}

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

export function draftTotals(lines: DraftLine[]): { net: number; gross: number } {
  let net = 0;
  let gross = 0;
  for (const line of lines) {
    const quantity = parseNumberField(line.quantity);
    const price = parseNumberField(line.unitPriceNet);
    if (Number.isNaN(quantity) || Number.isNaN(price)) continue;
    const lineNet = roundCents(quantity * price);
    net += lineNet;
    gross += lineNet + roundCents((lineNet * line.vatRate) / 100);
  }
  return { net: roundCents(net), gross: roundCents(gross) };
}

export function hasNegativeTotal(lines: DraftLine[]): boolean {
  return Math.round(draftTotals(lines).net * 100) < 0;
}

export function toLineItems(lines: DraftLine[], defaultUnit: string): LexofficeDraftLineItem[] {
  return lines.map((line) => ({
    description: line.description.trim(),
    quantity: parseNumberField(line.quantity),
    unitName: line.unitName.trim() || defaultUnit,
    unitPriceNet: parseNumberField(line.unitPriceNet),
    vatRate: line.vatRate,
  }));
}
