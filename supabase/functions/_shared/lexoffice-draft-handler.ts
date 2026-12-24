import { corsHeaders, jsonResponse } from "./cors.ts";
import type { CompanyAccessCheck } from "./company-access.ts";
import { callerEmailFromAuthHeader } from "./payment-auth.ts";
import { requirePermission } from "./permission.ts";
import { readJsonObject } from "./request-body.ts";
import { TABLE } from "./tables.ts";
import { failureResponse, HttpError, requireLiveFeature } from "./lexoffice-http.ts";
import {
  createInvoice,
  enabledCompanyKey,
  type LexofficeAddress,
  resolveContactByExactMatchOrCreate,
} from "./lexoffice-client.ts";
import {
  contactIsGone,
  DEFAULT_ALLOWED_VAT_RATES,
  draftPayload,
  dueDateFor,
  parseDraftRequest,
  storedLineItems,
} from "./lexoffice-draft.ts";

// deno-lint-ignore no-explicit-any
type Db = any;

export const CREATE_DRAFT_PERMISSION = "outgoing_invoices.create_draft";
const LOCAL_SAVE_ATTEMPTS = 3;
const MAX_BODY_CHARACTERS = 64_000;
const DUPLICATE_WINDOW_MS = 60_000;

export interface DraftDefaults {
  country: string;
  paymentTermLabelTemplate: string;
}

export interface DraftHandlerDeps {
  db: Db;
  accessCheckFor: (req: Request) => CompanyAccessCheck;
  defaults: () => Promise<DraftDefaults>;
  now?: () => Date;
  retryDelayMs?: number;
}

interface CustomerRow {
  id: string;
  company_id: string | null;
  name: string;
  is_company: boolean;
  address_street: string | null;
  address_zip: string | null;
  address_city: string | null;
  address_country_code: string | null;
  accounting_external_id: string | null;
}

async function allowedVatRates(db: Db, country: string): Promise<number[]> {
  const { data, error } = await db
    .from(TABLE.vatRates)
    .select("rate")
    .eq("country", country)
    .eq("is_active", true)
    .is("deleted_at", null);
  if (error) throw error;
  const rates = ((data ?? []) as { rate: number | string }[]).map((row) => Number(row.rate));
  return rates.length > 0 ? rates : DEFAULT_ALLOWED_VAT_RATES;
}

async function loadCustomer(db: Db, customerId: string, companyId: string): Promise<CustomerRow> {
  const { data, error } = await db
    .from(TABLE.customers)
    .select(
      "id, company_id, name, is_company, address_street, address_zip, address_city, address_country_code, accounting_external_id",
    )
    .eq("id", customerId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  const customer = data as CustomerRow | null;
  if (!customer || customer.company_id !== companyId) {
    throw new HttpError(404, "This customer was not found for this company.");
  }
  return customer;
}

async function contactIdFor(
  db: Db,
  apiKey: string,
  customer: CustomerRow,
  country: string,
): Promise<{ contactId: string; wasStored: boolean }> {
  if (customer.accounting_external_id) {
    return { contactId: customer.accounting_external_id, wasStored: true };
  }
  const latest = await db
    .from(TABLE.customers)
    .select("accounting_external_id")
    .eq("id", customer.id)
    .maybeSingle();
  if (latest.error) throw latest.error;
  const justLinked = (latest.data as { accounting_external_id: string | null } | null)
    ?.accounting_external_id;
  if (justLinked) return { contactId: justLinked, wasStored: true };
  if (!customer.address_street || !customer.address_zip || !customer.address_city) {
    throw new HttpError(
      400,
      "This customer is not in LexOffice yet and has no full address. Add street, postcode and city to the customer first.",
    );
  }
  const contactId = await resolveContactByExactMatchOrCreate(db, apiKey, customer.name, {
    version: 0,
    roles: { customer: {} },
    ...(customer.is_company
      ? { company: { name: customer.name } }
      : { person: { lastName: customer.name } }),
    addresses: {
      billing: [{
        street: customer.address_street,
        zip: customer.address_zip,
        city: customer.address_city,
        countryCode: customer.address_country_code ?? country,
      }],
    },
  });
  const { error } = await db
    .from(TABLE.customers)
    .update({ accounting_external_id: contactId })
    .eq("id", customer.id);
  if (error) {
    console.error("customer could not be linked to its LexOffice contact:", error.message);
    throw new HttpError(
      409,
      `The customer was created in LexOffice (contact ${contactId}) but could not be linked here. Try again.`,
    );
  }
  return { contactId, wasStored: false };
}

async function draftWasJustCreated(
  db: Db,
  request: { companyId: string; customerId: string; voucherDate: string },
  amountGross: number,
  now: Date,
): Promise<boolean> {
  const { data, error } = await db
    .from(TABLE.outgoingInvoices)
    .select("id")
    .eq("company_id", request.companyId)
    .eq("customer_id", request.customerId)
    .eq("invoice_date", request.voucherDate)
    .eq("amount_gross", amountGross)
    .eq("source", "app")
    .is("deleted_at", null)
    .gte("created_at", new Date(now.getTime() - DUPLICATE_WINDOW_MS).toISOString())
    .limit(1);
  if (error) throw error;
  return ((data ?? []) as unknown[]).length > 0;
}

function addressFor(customer: CustomerRow, contactId: string, country: string): LexofficeAddress {
  return {
    contactId,
    name: customer.name,
    street: customer.address_street ?? undefined,
    zip: customer.address_zip ?? undefined,
    city: customer.address_city ?? undefined,
    countryCode: customer.address_country_code ?? country,
  };
}

export async function handleDraftCreate(req: Request, deps: DraftHandlerDeps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "method not allowed" }, 405);

  const { db } = deps;
  try {
    await requireLiveFeature(db, CREATE_DRAFT_PERMISSION);
    const caller = await requirePermission(
      db,
      callerEmailFromAuthHeader(req),
      CREATE_DRAFT_PERMISSION,
    );
    const body = await readJsonObject(req, MAX_BODY_CHARACTERS);
    const defaults = await deps.defaults();
    const now = (deps.now ?? (() => new Date()))();
    const { request, totals } = parseDraftRequest(
      body,
      await allowedVatRates(db, defaults.country),
      now,
    );
    if (!(await deps.accessCheckFor(req)(request.companyId))) {
      throw new HttpError(403, "You do not have access to this company.");
    }

    const apiKey = await enabledCompanyKey(db, request.companyId);
    if (!apiKey) {
      throw new HttpError(
        400,
        "This company has no LexOffice key that is switched on. Save a key and switch it on first.",
      );
    }

    const customer = await loadCustomer(db, request.customerId, request.companyId);
    if (await draftWasJustCreated(db, request, totals.amountGross, now)) {
      throw new HttpError(
        409,
        "This draft was just created. Check the invoice list before creating it again.",
      );
    }
    const { contactId, wasStored } = await contactIdFor(db, apiKey, customer, defaults.country);
    const payload = draftPayload(
      request,
      addressFor(customer, contactId, defaults.country),
      defaults.paymentTermLabelTemplate,
    );

    let voucherId: string;
    try {
      voucherId = (await createInvoice(db, apiKey, payload, false)).id;
    } catch (error) {
      if (wasStored && contactIsGone(error)) {
        await db.from(TABLE.customers).update({ accounting_external_id: null }).eq(
          "id",
          customer.id,
        );
        throw new HttpError(
          409,
          "This customer no longer exists in LexOffice. Choose the customer again to create it there, then save the invoice.",
        );
      }
      throw error;
    }

    let lastError = "";
    for (let attempt = 1; attempt <= LOCAL_SAVE_ATTEMPTS; attempt++) {
      const { data, error } = await db
        .from(TABLE.outgoingInvoices)
        .insert({
          company_id: request.companyId,
          customer_id: request.customerId,
          accounting_external_id: voucherId,
          status: "draft",
          invoice_date: request.voucherDate,
          due_date: dueDateFor(request.voucherDate, request.paymentTermDays),
          amount_net: totals.amountNet,
          amount_gross: totals.amountGross,
          currency: "EUR",
          line_items: storedLineItems(totals),
          source: "app",
          created_by: caller.name ?? caller.email,
        })
        .select("id")
        .single();
      if (!error && data) {
        return jsonResponse({
          outgoingInvoiceId: (data as { id: string }).id,
          lexofficeVoucherId: voucherId,
        });
      }
      lastError = error?.message ?? "no row returned";
      if (attempt < LOCAL_SAVE_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, deps.retryDelayMs ?? 500 * attempt));
      }
    }
    console.error("lexoffice draft could not be saved locally:", lastError);
    throw new HttpError(
      500,
      `LexOffice saved the draft (LexOffice id ${voucherId}) but it could not be saved here. Open LexOffice to find the draft, or run a sync.`,
    );
  } catch (error) {
    return failureResponse("lexoffice-draft-create", error);
  }
}
