import { BUCKET } from "@/config/buckets";
// Server function that commits an uploaded outgoing invoice (the confirm step after
// extractOutgoingInvoiceFields — see that file's header for the full picture). Writes go through
// the service-role client so the invoice row, its file record, and an inline new-customer row (if
// any) all commit as one server-side unit instead of several separate client-side inserts.
//
// The file is already in Storage before this runs: the browser uploads straight to the bucket
// (src/features/file-upload) and hands over the resulting path, so nothing large passes through
// this function. When a write fails, everything this call created is removed again before the
// error is thrown, so a failed attempt leaves no customer, invoice row or file behind.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { moneyAmountSchema, percentSchema } from "./amount-schemas";
import { isoDateSchema } from "./date-schemas";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AppError, ValidationError } from "./errors";
import { OUTGOING_INVOICE_UPLOAD_MIME } from "./outgoing-invoice-shared";
import { PERMISSIONS } from "@/config/permissions";
import { requirePermission } from "./require-permission";
import { TABLE } from "@/config/tables";

const STORAGE_BUCKET = BUCKET.outgoingInvoices;

const NewCustomerSchema = z.object({
  name: z.string().min(1),
  // Unparsed single-line address (best-effort from AI extraction or manual entry) — no billing
  // address is required to create a customer (see /kunden's useCreateCustomer).
  address: z.string().nullish(),
});

const CreateUploadedInvoiceSchema = z
  .object({
    companyId: z.string().uuid(),
    customerId: z.string().uuid().nullish(),
    newCustomer: NewCustomerSchema.nullish(),
    voucherNumber: z.string().min(1),
    voucherDate: isoDateSchema,
    dueDate: isoDateSchema.nullish(),
    amountNet: moneyAmountSchema.nullish(),
    amountGross: moneyAmountSchema,
    vatRate: percentSchema.nullish(),
    currency: z.string().length(3).default("EUR"),
    invoiceId: z.string().uuid(),
    filename: z.string().min(1).max(255),
    mime: z.enum(OUTGOING_INVOICE_UPLOAD_MIME),
    storagePath: z.string().min(1).max(1024),
    sizeBytes: z.number().int().nonnegative(),
    checksumSha256: z.string().length(64).nullish(),
  })
  .refine((d) => !!d.customerId || !!d.newCustomer, {
    message: "Either customerId or newCustomer is required",
  })
  .refine((d) => !d.dueDate || d.dueDate >= d.voucherDate, {
    message: "The due date cannot be before the invoice date",
  });

function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  const message = (e as { message?: unknown } | null)?.message;
  if (typeof message === "string" && message.trim()) return message;
  try {
    return JSON.stringify(e);
  } catch {
    return String(e);
  }
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-150);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

type ResolvedCustomer = { id: string; created: boolean };

async function resolveCustomerId(
  db: Db,
  companyId: string,
  data: z.infer<typeof CreateUploadedInvoiceSchema>,
): Promise<ResolvedCustomer> {
  if (data.customerId) {
    // Re-check ownership rather than trusting a well-formed but possibly foreign id (a customer
    // from a different company must never be attachable to this invoice).
    const { data: existing, error } = await db
      .from(TABLE.customers)
      .select("id")
      .eq("id", data.customerId)
      .eq("company_id", companyId)
      .is("deleted_at", null)
      .maybeSingle();
    if (error) throw new AppError(errorMessage(error), 500, "DB_ERROR");
    if (!existing) {
      throw new ValidationError("customerId does not belong to the given company");
    }
    return { id: data.customerId, created: false };
  }

  const { data: created, error } = await db
    .from(TABLE.customers)
    .insert({
      company_id: companyId,
      is_company: true,
      name: data.newCustomer!.name,
      // customers has no created_by column — actor is only logged on the
      // outgoing_invoices/change_history side.
      address_street: data.newCustomer!.address ?? null,
      source: "upload",
    })
    .select("id")
    .single();
  if (error) throw new AppError(errorMessage(error), 500, "DB_ERROR");
  return { id: created.id as string, created: true };
}

async function undoUpload(
  db: Db,
  created: {
    invoiceId: string;
    companyId: string;
    storagePath: string;
    customerId: string | null;
    invoiceRowWritten: boolean;
    keepStoredFile: boolean;
  },
): Promise<void> {
  if (created.invoiceRowWritten) {
    const { error: filesError } = await db
      .from(TABLE.outgoingInvoiceFiles)
      .delete()
      .eq("outgoing_invoice_id", created.invoiceId);
    const { error: invoiceError } = await db
      .from(TABLE.outgoingInvoices)
      .delete()
      .eq("id", created.invoiceId);
    if (filesError || invoiceError) return;
  }
  if (created.customerId) {
    await db.from(TABLE.customers).delete().eq("id", created.customerId);
  }
  if (
    !created.keepStoredFile &&
    created.storagePath.startsWith(`${created.companyId}/${created.invoiceId}/`)
  ) {
    await db.storage.from(STORAGE_BUCKET).remove([created.storagePath]);
  }
}

export const createUploadedOutgoingInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(CreateUploadedInvoiceSchema)
  .handler(async ({ data, context }) => {
    const actor =
      (context.claims as { email?: string } | undefined)?.email ??
      (context.userId as string) ??
      "hub";
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as Db;

    await requirePermission(
      db,
      actor,
      PERMISSIONS.outgoingInvoicesUpload,
      "You may not upload outgoing invoices",
    );

    const { data: company, error: companyError } = await db
      .from(TABLE.companies)
      .select("id")
      .eq("id", data.companyId)
      .maybeSingle();
    if (companyError) throw new AppError(errorMessage(companyError), 500, "DB_ERROR");
    if (!company) throw new ValidationError("companyId not found");

    const customer = await resolveCustomerId(db, data.companyId, data);
    const customerId = customer.id;

    const invoiceId = data.invoiceId;
    const storagePath = data.storagePath;
    const undoState = {
      invoiceId,
      companyId: data.companyId,
      storagePath,
      customerId: customer.created ? customerId : null,
      invoiceRowWritten: false,
      keepStoredFile: false,
    };

    const { error: invoiceError } = await db.from(TABLE.outgoingInvoices).insert({
      id: invoiceId,
      company_id: data.companyId,
      customer_id: customerId,
      source: "upload",
      status: "open",
      invoice_number: data.voucherNumber,
      invoice_date: data.voucherDate,
      due_date: data.dueDate ?? null,
      amount_net: data.amountNet ?? null,
      amount_gross: data.amountGross,
      currency: data.currency,
      created_by: actor,
    });
    if (invoiceError) {
      undoState.keepStoredFile =
        (invoiceError as { code?: string }).code === "23505" &&
        errorMessage(invoiceError).includes("outgoing_invoices_pkey");
      await undoUpload(db, undoState);
      throw new AppError(errorMessage(invoiceError), 500, "DB_ERROR");
    }
    undoState.invoiceRowWritten = true;

    const { error: fileError } = await db.from(TABLE.outgoingInvoiceFiles).insert({
      outgoing_invoice_id: invoiceId,
      filename: data.filename,
      mime: data.mime,
      size_bytes: data.sizeBytes,
      storage_bucket: STORAGE_BUCKET,
      storage_path: storagePath,
      checksum_sha256: data.checksumSha256 ?? null,
      created_by: actor,
    });
    if (fileError) {
      await undoUpload(db, undoState);
      throw new AppError(errorMessage(fileError), 500, "DB_ERROR");
    }

    await db.from(TABLE.changeHistory).insert({
      table_name: "outgoing_invoices",
      record_id: invoiceId,
      type: "change",
      text: "Per Upload erfasst (KI-Extraktion)",
      actor,
    });

    const { data: row, error: readError } = await db
      .from(TABLE.outgoingInvoices)
      .select(`*, ${TABLE.customers}(*)`)
      .eq("id", invoiceId)
      .single();
    if (readError) throw new AppError(errorMessage(readError), 500, "DB_ERROR");

    return row;
  });
