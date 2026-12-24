import { asBoundedText, asUuid } from "./request-body.ts";
import { HttpError } from "./lexoffice-http.ts";
import type { LexofficeAddress, LexofficeInvoiceInput } from "./lexoffice-client.ts";

export const DEFAULT_ALLOWED_VAT_RATES = [0, 7, 19];
export const MAX_PAYMENT_TERM_DAYS = 365;
const MAX_LINES = 100;
const MAX_DESCRIPTION_LENGTH = 255;
const MAX_UNIT_NAME_LENGTH = 50;
const MAX_QUANTITY = 1_000_000;
const MAX_UNIT_PRICE = 1_000_000_000;
const FIRST_VALID_YEAR = 2000;
const MAX_DAYS_AHEAD = 366;

export interface DraftLine {
  description: string;
  quantity: number;
  unitName: string;
  unitPriceNet: number;
  vatRate: number;
}

export interface DraftRequest {
  companyId: string;
  customerId: string;
  voucherDate: string;
  paymentTermDays: number | null;
  lineItems: DraftLine[];
}

export interface DraftTotals {
  amountNet: number;
  amountGross: number;
  lines: (DraftLine & { amountGross: number })[];
}

export function roundToCents(amount: number): number {
  return Math.round(amount * 100) / 100;
}

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function dateIsSane(value: string, today: Date): boolean {
  if (!isRealDate(value)) return false;
  if (Number(value.slice(0, 4)) < FIRST_VALID_YEAR) return false;
  const latest = new Date(today.getTime() + MAX_DAYS_AHEAD * 86_400_000);
  return value <= latest.toISOString().slice(0, 10);
}

function lineFrom(raw: unknown, position: number, allowedRates: number[]): DraftLine {
  const label = `Line ${position}`;
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    throw new HttpError(400, `${label} is not valid.`);
  }
  const line = raw as Record<string, unknown>;
  const description = asBoundedText(line.description, MAX_DESCRIPTION_LENGTH);
  if (!description) throw new HttpError(400, `${label} needs a description.`);
  const unitName = asBoundedText(line.unitName, MAX_UNIT_NAME_LENGTH);
  if (!unitName) throw new HttpError(400, `${label} needs a unit, for example "Piece".`);
  const { quantity, unitPriceNet, vatRate } = line;
  if (
    typeof quantity !== "number" || !Number.isFinite(quantity) || quantity <= 0 ||
    quantity > MAX_QUANTITY
  ) {
    throw new HttpError(400, `${label} needs a quantity above zero.`);
  }
  if (
    typeof unitPriceNet !== "number" || !Number.isFinite(unitPriceNet) ||
    Math.abs(unitPriceNet) > MAX_UNIT_PRICE
  ) {
    throw new HttpError(400, `${label} needs a valid price.`);
  }
  if (typeof vatRate !== "number" || !allowedRates.includes(vatRate)) {
    throw new HttpError(400, `${label} needs a VAT rate of ${allowedRates.join(", ")} percent.`);
  }
  return { description, quantity, unitName, unitPriceNet, vatRate };
}

export function draftTotals(lines: DraftLine[]): DraftTotals {
  let net = 0;
  let gross = 0;
  const withGross = lines.map((line) => {
    const lineNet = roundToCents(line.unitPriceNet * line.quantity);
    const lineGross = lineNet + roundToCents((lineNet * line.vatRate) / 100);
    net += lineNet;
    gross += lineGross;
    return { ...line, amountGross: roundToCents(lineGross) };
  });
  return { amountNet: roundToCents(net), amountGross: roundToCents(gross), lines: withGross };
}

export function parseDraftRequest(
  body: Record<string, unknown>,
  allowedRates: number[],
  today: Date,
): { request: DraftRequest; totals: DraftTotals } {
  const companyId = asUuid(body.companyId);
  if (!companyId) throw new HttpError(400, "companyId must be a valid id.");
  const customerId = asUuid(body.customerId);
  if (!customerId) throw new HttpError(400, "Choose a customer.");

  const voucherDate = typeof body.voucherDate === "string" ? body.voucherDate : "";
  if (!dateIsSane(voucherDate, today)) {
    throw new HttpError(
      400,
      "The invoice date is not valid. Use a date from the year 2000 up to one year ahead.",
    );
  }

  let paymentTermDays: number | null = null;
  if (body.paymentTermDays !== undefined && body.paymentTermDays !== null) {
    const days = body.paymentTermDays;
    if (
      typeof days !== "number" || !Number.isInteger(days) || days < 0 ||
      days > MAX_PAYMENT_TERM_DAYS
    ) {
      throw new HttpError(
        400,
        `The payment term must be a whole number of days from 0 to ${MAX_PAYMENT_TERM_DAYS}.`,
      );
    }
    paymentTermDays = days;
  }

  if (!Array.isArray(body.lineItems) || body.lineItems.length === 0) {
    throw new HttpError(400, "Add at least one line to the invoice.");
  }
  if (body.lineItems.length > MAX_LINES) {
    throw new HttpError(400, `An invoice can have at most ${MAX_LINES} lines.`);
  }
  const lineItems = body.lineItems.map((raw, index) => lineFrom(raw, index + 1, allowedRates));

  const totals = draftTotals(lineItems);
  if (totals.amountNet < 0 || totals.amountGross < 0) {
    throw new HttpError(400, "The invoice total must not be negative.");
  }

  return { request: { companyId, customerId, voucherDate, paymentTermDays, lineItems }, totals };
}

export function dueDateFor(voucherDate: string, paymentTermDays: number | null): string | null {
  if (paymentTermDays === null) return null;
  const due = new Date(`${voucherDate}T00:00:00Z`);
  due.setUTCDate(due.getUTCDate() + paymentTermDays);
  return due.toISOString().slice(0, 10);
}

export function storedLineItems(totals: DraftTotals) {
  return totals.lines.map((line) => ({
    description: line.description,
    quantity: line.quantity,
    unit_name: line.unitName,
    amount_net: line.unitPriceNet,
    vat_rate: line.vatRate,
    amount_gross: line.amountGross,
  }));
}

export function draftPayload(
  request: DraftRequest,
  address: LexofficeAddress,
  paymentTermLabelTemplate: string,
): LexofficeInvoiceInput {
  const timestamp = `${request.voucherDate}T12:00:00.000Z`;
  const label = paymentTermLabelTemplate.trim();
  const days = request.paymentTermDays;
  return {
    voucherDate: timestamp,
    address,
    lineItems: request.lineItems.map((line) => ({
      type: "custom" as const,
      name: line.description,
      quantity: line.quantity,
      unitName: line.unitName,
      unitPrice: { currency: "EUR", netAmount: line.unitPriceNet, taxRatePercentage: line.vatRate },
    })),
    totalPrice: { currency: "EUR" },
    taxConditions: { taxType: "net" },
    shippingConditions: { shippingDate: timestamp, shippingType: "service" },
    ...(days !== null && label
      ? {
        paymentConditions: {
          paymentTermDuration: days,
          paymentTermLabel: label.replace("{{days}}", String(days)),
        },
      }
      : {}),
  };
}

export function contactIsGone(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  return /referenced entity with the id .* does not exist/i.test(text);
}
