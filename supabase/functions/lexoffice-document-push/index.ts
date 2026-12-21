import { serviceClient } from "../_shared/supabase.ts";
import { callerEmailFromAuthHeader, isServiceRoleRequest } from "../_shared/payment-auth.ts";
import { requirePermission } from "../_shared/permission.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { asUuid, readJsonObject } from "../_shared/request-body.ts";
import { TABLE } from "../_shared/tables.ts";
import {
  attachVoucherFile,
  createPurchaseVoucher,
  featureIsLive,
  findPurchaseVoucher,
  friendlyLexofficeError,
  lexofficeKey,
  listPostingCategories,
  type LexofficePurchaseVoucherInput,
  type LexofficeVoucherItem,
  resolveContactByExactMatchOrCreate,
  staleClaimFilter,
} from "../_shared/lexoffice-client.ts";
import { invoiceWording, taxDefaults, type InvoiceWording } from "../_shared/tenant-config.ts";

// deno-lint-ignore no-explicit-any
type Db = any;

const FEATURE = "lexoffice.document_sync";

interface DocumentRow {
  id: string;
  invoice_number: string | null;
  document_date: string | null;
  due_date: string | null;
  amount_net: number | null;
  amount_gross: number | null;
  vat_rate: number | null;
  vat_amount: number | null;
  currency: string | null;
  payment_method: string | null;
  payment_reference: string | null;
  note: string | null;
  service_description: string | null;
  issuer: string | null;
  supplier_id: string | null;
  category_id: string | null;
  property_id: string | null;
  workflow_status: string;
  accounting_external_id: string | null;
}

interface SupplierRow {
  id: string;
  name: string;
  vat_id: string | null;
  email: string | null;
  phone: string | null;
  fax: string | null;
  accounting_external_id: string | null;
  marketplace_platform_id: string | null;
}

interface DocumentLineItemRow {
  amount: number | null;
  vat_rate: number | null;
}

interface MarketplacePlatformRow {
  collective_contact_name: string;
  accounting_external_id: string | null;
}

interface CategoryRow {
  id: string;
  name: string;
  lexware_category_id: string | null;
}

interface DocumentFileRow {
  storage_bucket: string | null;
  storage_path: string | null;
  filename: string | null;
  size_bytes: number | null;
}

const LEXWARE_MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

async function claimDocument(db: Db, id: string): Promise<DocumentRow | null> {
  const { data, error } = await staleClaimFilter(
    db
      .from(TABLE.documents)
      .update({ lexoffice_sync_requested_at: new Date().toISOString() })
      .eq("id", id)
      .in("workflow_status", ["approved_final", "paid"])
      .is("accounting_external_id", null)
      .is("deleted_at", null)
      // Hard and unconditional, not left to workflow status or UI convention: a privately paid
      // document must never reach Lexware, however it got approved.
      .eq("private_hold", false)
      .eq("is_demo", false),
  )
    .select(
      "id, invoice_number, document_date, due_date, amount_net, amount_gross, vat_rate, vat_amount, currency, payment_method, payment_reference, note, service_description, issuer, supplier_id, category_id, property_id, workflow_status, accounting_external_id",
    )
    .maybeSingle();
  if (error) throw new Error(`claim failed: ${error.message}`);
  return data as DocumentRow | null;
}

async function loadSupplier(db: Db, supplierId: string): Promise<SupplierRow> {
  const { data, error } = await db
    .from(TABLE.suppliers)
    .select("id, name, vat_id, email, phone, fax, accounting_external_id, marketplace_platform_id")
    .eq("id", supplierId)
    .single();
  if (error) throw new Error(`supplier lookup failed: ${error.message}`);
  return data as SupplierRow;
}

async function loadPropertyName(db: Db, propertyId: string): Promise<string | null> {
  const { data, error } = await db
    .from(TABLE.properties)
    .select("name")
    .eq("id", propertyId)
    .maybeSingle();
  if (error) throw new Error(`property lookup failed: ${error.message}`);
  return (data as { name: string } | null)?.name ?? null;
}

async function loadLineItems(db: Db, documentId: string): Promise<DocumentLineItemRow[]> {
  const { data, error } = await db
    .from(TABLE.documentLineItems)
    .select("amount, vat_rate")
    .eq("document_id", documentId)
    .order("position", { ascending: true, nullsFirst: false });
  if (error) throw new Error(`line item lookup failed: ${error.message}`);
  return (data ?? []) as DocumentLineItemRow[];
}

async function loadCategory(db: Db, categoryId: string): Promise<CategoryRow> {
  const { data, error } = await db
    .from(TABLE.categories)
    .select("id, name, lexware_category_id")
    .eq("id", categoryId)
    .single();
  if (error) throw new Error(`category lookup failed: ${error.message}`);
  return data as CategoryRow;
}

// Lexware's contacts API accepts at most one entry per emailAddresses/phoneNumbers category
// (https://developers.lexware.io/docs/#contacts-endpoint), so a value is sent as a one-item array
// or left out entirely -- never an empty array, which the API rejects the same as a wrong type.
function newVendorContactPayload(supplier: SupplierRow): Record<string, unknown> {
  const emailAddresses = supplier.email ? { business: [supplier.email] } : undefined;
  const phoneNumbers = supplier.phone || supplier.fax
    ? {
      ...(supplier.phone ? { business: [supplier.phone] } : {}),
      ...(supplier.fax ? { fax: [supplier.fax] } : {}),
    }
    : undefined;
  return {
    version: 0,
    roles: { vendor: {} },
    company: {
      name: supplier.name,
      ...(supplier.vat_id ? { vatRegistrationId: supplier.vat_id } : {}),
    },
    ...(emailAddresses ? { emailAddresses } : {}),
    ...(phoneNumbers ? { phoneNumbers } : {}),
  };
}

async function loadMarketplacePlatform(
  db: Db,
  platformId: string,
): Promise<MarketplacePlatformRow> {
  const { data, error } = await db
    .from(TABLE.marketplacePlatforms)
    .select("collective_contact_name, accounting_external_id")
    .eq("id", platformId)
    .single();
  if (error) throw new Error(`marketplace platform lookup failed: ${error.message}`);
  return data as MarketplacePlatformRow;
}

// A bookkeeper who books every seller on a given marketplace onto one contact (Amazon, eBay, ...)
// never wants a new Lexware contact per seller -- the platform, not the supplier row, owns the one
// contact every supplier selling through it shares.
async function resolveMarketplaceContactId(
  db: Db,
  apiKey: string,
  platformId: string,
): Promise<string> {
  const platform = await loadMarketplacePlatform(db, platformId);
  if (platform.accounting_external_id) return platform.accounting_external_id;

  const contactId = await resolveContactByExactMatchOrCreate(
    db,
    apiKey,
    platform.collective_contact_name,
    { version: 0, roles: { vendor: {} }, company: { name: platform.collective_contact_name } },
  );

  const { error } = await db
    .from(TABLE.marketplacePlatforms)
    .update({ accounting_external_id: contactId })
    .eq("id", platformId);
  if (error) {
    throw new Error(`could not store the Lexware contact id for this platform: ${error.message}`);
  }

  return contactId;
}

async function resolveVendorContactId(
  db: Db,
  apiKey: string,
  supplier: SupplierRow,
): Promise<string> {
  if (supplier.marketplace_platform_id) {
    return await resolveMarketplaceContactId(db, apiKey, supplier.marketplace_platform_id);
  }
  if (supplier.accounting_external_id) return supplier.accounting_external_id;

  const contactId = await resolveContactByExactMatchOrCreate(
    db,
    apiKey,
    supplier.name,
    newVendorContactPayload(supplier),
  );

  const { error } = await db
    .from(TABLE.suppliers)
    .update({ accounting_external_id: contactId })
    .eq("id", supplier.id);
  if (error) throw new Error(`could not store the Lexware contact id: ${error.message}`);

  return contactId;
}

async function loadDocumentFile(db: Db, documentId: string): Promise<DocumentFileRow | null> {
  const { data, error } = await db
    .from(TABLE.documentFiles)
    .select("storage_bucket, storage_path, filename, size_bytes")
    .eq("document_id", documentId)
    .eq("role", "original")
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(`document file lookup failed: ${error.message}`);
  return data as DocumentFileRow | null;
}

function tooLargeForLexware(sizeBytes: number | null): boolean {
  return sizeBytes !== null && sizeBytes > LEXWARE_MAX_ATTACHMENT_BYTES;
}

function attachmentTooLargeNote(sizeBytes: number): string {
  const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(1);
  return `The document reached Lexware, but the file is ${sizeMb} MB and Lexware only accepts ` +
    "files up to 5 MB. Add the file there by hand, or save it smaller and send it again.";
}

interface Attachment {
  base64: string;
  filename: string;
}

// The booking has to reach the tax firm even when its file cannot, so an oversized file is
// reported against a voucher that was still created rather than stopping the handover.
async function downloadAttachment(
  db: Db,
  file: DocumentFileRow,
): Promise<{ attachment: Attachment | null; tooLargeBytes: number | null }> {
  if (tooLargeForLexware(file.size_bytes)) {
    return { attachment: null, tooLargeBytes: file.size_bytes };
  }
  const { data, error } = await db.storage
    .from(file.storage_bucket as string)
    .download(file.storage_path as string);
  if (error) throw new Error(`could not read the stored file: ${error.message}`);
  const blob = data as Blob;
  if (tooLargeForLexware(blob.size)) return { attachment: null, tooLargeBytes: blob.size };
  return {
    attachment: { base64: await blobToBase64(blob), filename: file.filename ?? "document.pdf" },
    tooLargeBytes: null,
  };
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

// Only the forms the pipeline is known to write, rendered the way the client's tax firm reads
// them. An unrecognised value (including "Bezahlt", which names a paid status, not a method) is
// never guessed at -- see the decision note on postingTextParts just below.
const PAYMENT_METHOD_LABELS: Record<string, string> = {
  directdebit: "Lastschrift",
  sepalastschrift: "Lastschrift",
  lastschrift: "Lastschrift",
  "überweisung": "Überweisung",
  ueberweisung: "Überweisung",
  banktransfer: "Überweisung",
  creditcard: "Kreditkarte",
  kreditkarte: "Kreditkarte",
  cash: "Bar",
  bar: "Bar",
  paypal: "PayPal",
};

function normalizedPaymentMethodKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/[\s_-]+/g, "");
}

function germanPaymentMethod(raw: string | null): string | null {
  if (!raw) return null;
  return PAYMENT_METHOD_LABELS[normalizedPaymentMethodKey(raw)] ?? null;
}

interface PostingTextPart {
  key: "paymentMethod" | "serviceDescription" | "paymentReference" | "property";
  value: string;
}

function postingTextParts(doc: DocumentRow, propertyName: string | null): PostingTextPart[] {
  // The client chose to leave the payment-method part out of the text when none is recognised,
  // rather than refuse the push until one is set on the document (the same shape as
  // refuseMissingVatRate further down) -- most of the waiting backlog has no payment method
  // recorded, and blocking on it would mean typing one in by hand for almost all of them.
  // See .dev/client/open-items/2026-12-11-fix-lexware-posting-text-composition.md for the decision.
  const paymentMethod = germanPaymentMethod(doc.payment_method);
  const candidates: (PostingTextPart | null)[] = [
    paymentMethod ? { key: "paymentMethod", value: paymentMethod } : null,
    doc.service_description?.trim()
      ? { key: "serviceDescription", value: doc.service_description.trim() }
      : null,
    doc.payment_reference?.trim()
      ? { key: "paymentReference", value: doc.payment_reference.trim() }
      : null,
    propertyName?.trim() ? { key: "property", value: propertyName.trim() } : null,
  ];
  return candidates.filter((part): part is PostingTextPart => part !== null);
}

const POSTING_TEXT_SEPARATOR = " · ";
const POSTING_TEXT_MAX_LENGTH = 255;

// Never shortens the payment reference -- it is how a reader finds the matching order or bank
// transaction again. The service description absorbs a trim instead, since it still reads fine
// shortened with an ellipsis.
function buildNote(doc: DocumentRow, propertyName: string | null, wording: InvoiceWording): string {
  const parts = postingTextParts(doc, propertyName);
  if (parts.length === 0) return wording.documentFallbackLabel;

  const joined = (list: PostingTextPart[]) =>
    list.map((part) => part.value).join(POSTING_TEXT_SEPARATOR);
  const text = joined(parts);
  if (text.length <= POSTING_TEXT_MAX_LENGTH) return text;

  const serviceDescriptionPart = parts.find((part) => part.key === "serviceDescription");
  if (!serviceDescriptionPart) return text.slice(0, POSTING_TEXT_MAX_LENGTH);

  const overBy = text.length - POSTING_TEXT_MAX_LENGTH;
  const keep = Math.max(0, serviceDescriptionPart.value.length - overBy - 1);
  serviceDescriptionPart.value = `${serviceDescriptionPart.value.slice(0, keep)}…`;
  const shortened = joined(parts);
  return shortened.length <= POSTING_TEXT_MAX_LENGTH
    ? shortened
    : shortened.slice(0, POSTING_TEXT_MAX_LENGTH);
}

// Null disables the cut-off entirely, same as before this setting existed -- the value itself is
// set from the admin panel, never decided here. Shown to the bookkeeper through the same
// lexoffice_sync_error mechanism every other refusal in this file already uses.
function refuseDocumentBeforeCutoff(doc: DocumentRow, cutoffDate: string | null): void {
  if (!cutoffDate || !doc.document_date || doc.document_date >= cutoffDate) return;
  throw new Error(
    `This document is dated before ${cutoffDate}, the date set for starting Lexware transfers. ` +
      "It is not sent automatically. Enter it in Lexware by hand if it still needs to be there.",
  );
}

function hasConfidentFigures(doc: DocumentRow): boolean {
  if (doc.vat_rate === null || doc.amount_net === null || doc.amount_gross === null) return false;
  if (doc.currency !== null && doc.currency !== "EUR") return false;
  const expectedGross = doc.amount_net + (doc.vat_amount ?? 0);
  return Math.abs(expectedGross - doc.amount_gross) < 0.01;
}

function addDays(isoDate: string, days: number): string {
  const moved = new Date(`${isoDate}T00:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

// An open voucher must carry a due date or Lexware refuses to save it later, so one is worked out
// from the payment term when the document itself does not name it.
function dueDateFor(doc: DocumentRow, paymentTermDays: number): string {
  if (doc.due_date) return doc.due_date;
  const term = Number.isFinite(paymentTermDays) && paymentTermDays >= 0 ? paymentTermDays : 0;
  return addDays(doc.document_date ?? today(), term);
}

// vat_rates.country exists because the same percentage can be valid in one country and not
// another (its own unique index is (country, rate)); this validation is for domestic documents,
// so it reads only this tenant's own country's rates, not whatever a cross-border supplier added.
async function activeVatRates(db: Db): Promise<number[]> {
  const { country } = await taxDefaults();
  const { data, error } = await db
    .from(TABLE.vatRates)
    .select("rate")
    .eq("country", country)
    .eq("is_active", true)
    .is("deleted_at", null);
  if (error) throw new Error(`VAT rate lookup failed: ${error.message}`);
  return ((data ?? []) as { rate: number }[]).map((row) => Number(row.rate));
}

function refuseAmountsLexwareCannotBook(doc: DocumentRow): void {
  const negative = [doc.amount_net, doc.amount_gross, doc.vat_amount].some(
    (amount) => amount !== null && amount < 0,
  );
  if (negative) {
    throw new Error(
      "This document has a negative amount, so it is a credit note, not an invoice. " +
        "Enter it in Lexware by hand.",
    );
  }
}

// The same account/category can legitimately carry different rates (e.g. Bewirtung at 19% or
// 7%), so a missing rate must stop here for a human to read it off the document — never fall
// back to a tenant-wide default, which would silently book a guess as if it were read.
function refuseMissingVatRate(doc: DocumentRow): void {
  if (doc.vat_rate !== null) return;
  throw new Error(
    "This document has no VAT rate yet. Read it off the document and set it here, then try again.",
  );
}

function refuseVatRateTheCategoryCannotCarry(doc: DocumentRow, allowed: number[]): void {
  if (doc.vat_rate === null) return;
  const rate = Number(doc.vat_rate);
  if (allowed.some((one) => Math.abs(one - rate) < 0.01)) return;
  throw new Error(
    `The VAT rate ${rate}% is not set up here. Allowed rates: ${allowed.join("%, ")}%. ` +
      "Change the rate on the document, or add it under master data.",
  );
}

// Lexware rejects a nonzero rate on these; confirmed live (406 invalid_taxamount), not guessed. No
// field marks this on the category, only the name. "Zu prüfen"/"Durchlaufende Posten"/"Geldtransit"
// need a human to resolve what the document actually is, so a nonzero rate still refuses. A private
// withdrawal or deposit (money leaving/entering the company for a private reason) is definitionally
// zero-rated instead, so those two force the rate to zero rather than stopping the push -- see
// forcesZeroRate below.
const ZERO_RATE_ONLY_CATEGORY = /Zu prüfen|Durchlaufende Posten|Geldtransit/;
const ZERO_RATE_OVERRIDE_CATEGORY = /Privatentnahmen|Privateinlagen/;
const REVERSE_CHARGE_CATEGORY = /§13b|Innergemeinschaftlicher Erwerb/;
const RATE_LEXWARE_NEVER_ACCEPTS = 20;

interface CategoryRateRule {
  allowsZeroRateOnly: boolean;
  isReverseCharge: boolean;
  forcesZeroRate: boolean;
}

async function categoryRateRule(
  db: Db,
  apiKey: string,
  category: CategoryRow,
): Promise<{ name: string; rule: CategoryRateRule } | null> {
  const postingCategories = await listPostingCategories(db, apiKey);
  const matched = postingCategories.find((one) => one.id === category.lexware_category_id);
  if (!matched) return null;
  return {
    name: matched.name,
    rule: {
      allowsZeroRateOnly: ZERO_RATE_ONLY_CATEGORY.test(matched.name),
      isReverseCharge: REVERSE_CHARGE_CATEGORY.test(matched.name),
      forcesZeroRate: ZERO_RATE_OVERRIDE_CATEGORY.test(matched.name),
    },
  };
}

async function refuseRateTheCategoryRejects(
  db: Db,
  apiKey: string,
  doc: DocumentRow,
  category: CategoryRow,
): Promise<void> {
  if (doc.vat_rate === null) return;
  const rate = Number(doc.vat_rate);

  if (rate === RATE_LEXWARE_NEVER_ACCEPTS) {
    throw new Error(
      `Lexware does not accept a VAT rate of ${rate}%. Correct the rate on the document, ` +
        "then try again.",
    );
  }

  const found = await categoryRateRule(db, apiKey, category);
  if (!found) return;

  if (found.rule.allowsZeroRateOnly && rate !== 0) {
    throw new Error(
      `The category "${found.name}" only allows a VAT rate of 0%, but this document has ` +
        `${rate}%. Change the category or the rate, then try again.`,
    );
  }

  if (found.rule.isReverseCharge && rate === 0) {
    throw new Error(
      `The category "${found.name}" does not allow a VAT rate of 0%. Change the category or ` +
        "the rate, then try again.",
    );
  }
}

// On a reverse-charge category the buyer accounts for the VAT, so Lexware keeps the normal rate
// but refuses any tax amount above zero.
function taxAmountFor(taxAmount: number, isReverseCharge: boolean): number {
  return isReverseCharge ? 0 : taxAmount;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

// Splits a gross figure at a VAT rate into its net and tax parts -- the tax part is always gross
// minus net, never computed the other way round, so the two reassembled always equal the gross
// figure exactly, whatever rounding the rate itself introduces.
function splitGross(grossAmount: number, vatRatePercent: number): { netAmount: number; taxAmount: number } {
  const netAmount = round2(grossAmount / (1 + vatRatePercent / 100));
  return { netAmount, taxAmount: round2(grossAmount - netAmount) };
}

interface VoucherLine {
  grossAmount: number;
  vatRate: number;
}

// Each raw line keeps its own rate, which is what lets a 7%/19% mixed document push at all. Any
// rounding left over from splitting every line separately is folded into the last one, so the
// items a voucher carries always sum to exactly the figures the document itself reports, never a
// cent short or over -- `targetGrossAmount`/`targetTaxAmount` are those already-reverse-charge- and
// zero-rate-adjusted document totals, not recomputed from the lines here.
function voucherItemsFromLines(
  lines: VoucherLine[],
  categoryId: string,
  taxType: "net" | "gross",
  isReverseCharge: boolean,
  forcesZeroRate: boolean,
  targetGrossAmount: number,
  targetTaxAmount: number,
): LexofficeVoucherItem[] {
  const items = lines.map((line) => {
    const taxRatePercent = forcesZeroRate ? 0 : line.vatRate;
    const { netAmount, taxAmount: splitTax } = splitGross(line.grossAmount, taxRatePercent);
    const taxAmount = isReverseCharge ? 0 : splitTax;
    const amount = taxType === "net" || isReverseCharge ? netAmount : line.grossAmount;
    return { amount: round2(amount), taxAmount: round2(taxAmount), taxRatePercent, categoryId };
  });

  const targetAmountSum = round2(
    taxType === "net" ? targetGrossAmount - targetTaxAmount : targetGrossAmount,
  );
  const amountDrift = round2(
    targetAmountSum - round2(items.reduce((sum, item) => sum + item.amount, 0)),
  );
  const taxDrift = round2(
    targetTaxAmount - round2(items.reduce((sum, item) => sum + item.taxAmount, 0)),
  );
  const last = items[items.length - 1];
  last.amount = round2(last.amount + amountDrift);
  last.taxAmount = round2(last.taxAmount + taxDrift);
  return items;
}

async function buildVoucherPayload(
  doc: DocumentRow,
  category: CategoryRow,
  contactId: string,
  isReverseCharge: boolean,
  forcesZeroRate: boolean,
  propertyName: string | null,
  lineItems: DocumentLineItemRow[],
): Promise<LexofficePurchaseVoucherInput> {
  const tax = await taxDefaults();
  const wording = await invoiceWording();
  const amountNet = doc.amount_net ?? 0;
  const amountGross = doc.amount_gross ?? amountNet;
  const open = hasConfidentFigures(doc);
  const taxType: "net" | "gross" = open ? "net" : "gross";

  // A private withdrawal books the full amount that left the company account, not its net
  // portion -- there is no VAT to deduct once the rate is forced to zero.
  const grossToSend = forcesZeroRate ? amountGross : (isReverseCharge ? amountNet : amountGross);
  const taxAmount = forcesZeroRate || isReverseCharge
    ? 0
    : taxAmountFor(doc.vat_amount ?? Math.max(0, amountGross - amountNet), isReverseCharge);

  // Several real line items only when the document actually has more than one -- a single row (or
  // none, the common case for a document the pipeline never itemised) keeps using the document's
  // own aggregate figures exactly as before, so every document that already pushes correctly today
  // keeps pushing the same way.
  const lines: VoucherLine[] = lineItems.length > 1
    ? lineItems.map((item) => ({
      grossAmount: item.amount ?? 0,
      vatRate: Number(item.vat_rate ?? doc.vat_rate ?? 0),
    }))
    : [{ grossAmount: grossToSend, vatRate: Number(doc.vat_rate ?? 0) }];

  const voucherItems = voucherItemsFromLines(
    lines,
    category.lexware_category_id as string,
    taxType,
    isReverseCharge,
    forcesZeroRate,
    grossToSend,
    taxAmount,
  );

  return {
    type: "purchaseinvoice",
    voucherStatus: open ? "open" : "unchecked",
    voucherNumber: doc.invoice_number ?? doc.id,
    voucherDate: doc.document_date ?? today(),
    dueDate: open ? dueDateFor(doc, tax.paymentTermDays) : doc.due_date ?? undefined,
    totalGrossAmount: grossToSend,
    totalTaxAmount: taxAmount,
    taxType,
    contactId,
    voucherItems,
    remark: buildNote(doc, propertyName, wording),
  };
}

async function callerMaySend(db: Db, req: Request, documentId: string): Promise<boolean> {
  if (isServiceRoleRequest(req)) return true;
  try {
    await requirePermission(db, callerEmailFromAuthHeader(req), FEATURE);
  } catch {
    return false;
  }
  const asCaller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization")! } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await asCaller
    .from(TABLE.documents)
    .select("id")
    .eq("id", documentId)
    .maybeSingle();
  return !!data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "method not allowed" }, 405);

  const db: Db = serviceClient();
  let claimedId: string | null = null;

  try {
    if (!(await featureIsLive(db, FEATURE))) return jsonResponse({ skipped: "feature not live" });

    const body = await readJsonObject(req);
    const documentId = asUuid(body.document_id);
    if (!documentId) return jsonResponse({ error: "document_id must be a valid id" }, 400);
    if (!(await callerMaySend(db, req, documentId))) {
      return jsonResponse({ error: "you may not send this document to Lexware" }, 403);
    }

    const doc = await claimDocument(db, documentId);
    if (!doc) {
      return jsonResponse(
        {
          error: "document not eligible — already synced, not approved, or being synced right now",
        },
        409,
      );
    }
    claimedId = doc.id;

    refuseDocumentBeforeCutoff(doc, (await taxDefaults()).lexwareTransferCutoffDate);

    if (!doc.supplier_id) throw new Error("This document has no supplier yet. Add one first.");
    if (!doc.category_id) throw new Error("This document has no category yet. Add one first.");

    const supplier = await loadSupplier(db, doc.supplier_id);
    const category = await loadCategory(db, doc.category_id);
    if (!category.lexware_category_id) {
      throw new Error(
        `The category "${category.name}" is not linked to a Lexware category yet. ` +
          "Link it under master data, then try again.",
      );
    }

    refuseAmountsLexwareCannotBook(doc);
    refuseMissingVatRate(doc);
    refuseVatRateTheCategoryCannotCarry(doc, await activeVatRates(db));

    const apiKey = await lexofficeKey(db);
    await refuseRateTheCategoryRejects(db, apiKey, doc, category);
    const categoryRule = await categoryRateRule(db, apiKey, category);
    const isReverseCharge = categoryRule?.rule.isReverseCharge ?? false;
    const forcesZeroRate = categoryRule?.rule.forcesZeroRate ?? false;

    const file = await loadDocumentFile(db, doc.id);
    const stored = file?.storage_bucket && file?.storage_path ? file : null;
    const { attachment, tooLargeBytes } = stored
      ? await downloadAttachment(db, stored)
      : { attachment: null, tooLargeBytes: null };

    const propertyName = doc.property_id ? await loadPropertyName(db, doc.property_id) : null;
    const lineItems = await loadLineItems(db, doc.id);

    const contactId = await resolveVendorContactId(db, apiKey, supplier);
    const payload = await buildVoucherPayload(
      doc,
      category,
      contactId,
      isReverseCharge,
      forcesZeroRate,
      propertyName,
      lineItems,
    );

    const alreadyThere = await findPurchaseVoucher(
      db,
      apiKey,
      payload.voucherNumber,
      payload.voucherDate,
      payload.totalGrossAmount,
    );
    const created = alreadyThere
      ? { id: alreadyThere }
      : await createPurchaseVoucher(db, apiKey, payload);

    // Attempted even for a found (not just-created) voucher: there is no way to ask Lexware
    // whether it already has a file, and re-attaching is safer than risking one with none at all.
    if (attachment) {
      await attachVoucherFile(db, apiKey, created.id, attachment.base64, attachment.filename);
    }

    const { error: updateError } = await db
      .from(TABLE.documents)
      .update({
        accounting_external_id: created.id,
        lexoffice_sync_error: tooLargeBytes === null ? null : attachmentTooLargeNote(tooLargeBytes),
      })
      .eq("id", doc.id);
    if (updateError) {
      throw new Error(`could not record the Lexware voucher id: ${updateError.message}`);
    }

    return jsonResponse({ documentId: doc.id, lexwareVoucherId: created.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (claimedId) {
      await db
        .from(TABLE.documents)
        .update({
          lexoffice_sync_requested_at: null,
          lexoffice_sync_error: friendlyLexofficeError(message),
        })
        .eq("id", claimedId);
    }
    console.error("lexoffice-document-push failed:", message);
    return jsonResponse({ error: friendlyLexofficeError(message) }, 502);
  }
});
