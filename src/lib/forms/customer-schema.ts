import { z } from "zod";

/**
 * What a customer needs before it can be created.
 *
 * One definition, so every screen that creates a customer asks for the same things. Today that is
 * the new-customer dialog on the Kunden screen (`src/routes/kunden/index.tsx`), which passes
 * `adressePflicht: false`: this client keeps its customers locally and no external system demands an
 * address there.
 *
 * `adressePflicht: true` is for a caller that hands the customer to LexOffice, which refuses to
 * invoice a contact with no billing address. No such screen exists yet, so that branch has no call
 * site: it is the rule written down where the schema is, not a promise that something uses it.
 *
 * Messages come in through `t` and each names a fix, with an example where the format matters. A
 * rule that only says "invalid" leaves the reader to guess what shape the answer has.
 */
export function customerSchema(
  t: (key: string) => string,
  { addressRequired = true }: { addressRequired?: boolean } = {},
) {
  // Trimmed BEFORE the union, not inside its second branch. A field holding only spaces is empty as
  // far as the person filling it in is concerned, but `z.literal("")` does not match "  " and the
  // rule behind it then rejects it, so an optional field answered with a stray space produced
  // "Bitte eine gültige PLZ eingeben".
  const optional = <T extends z.ZodTypeAny>(field: T) =>
    addressRequired
      ? field
      : z.preprocess(
          (v) => (typeof v === "string" ? v.trim() : v),
          z.union([z.literal(""), field]).optional(),
        );
  const maybe = <T extends z.ZodTypeAny>(field: T) =>
    z
      .preprocess((v) => (typeof v === "string" ? v.trim() : v), z.union([z.literal(""), field]))
      .optional();
  const tooLong = t("customers.validation.tooLong");
  return z.object({
    companyId: z.string().min(1, t("customers.validation.company")),
    name: z.string().trim().min(1, t("customers.validation.name")).max(200, tooLong),
    addressStreet: optional(
      z.string().trim().min(1, t("customers.validation.street")).max(200, tooLong),
    ),
    addressZip: optional(
      z
        .string()
        .trim()
        .regex(/^[0-9A-Za-z -]{3,10}$/, t("customers.validation.zip")),
    ),
    addressCity: optional(
      z.string().trim().min(1, t("customers.validation.city")).max(200, tooLong),
    ),
    email: z
      .union([
        z.literal(""),
        z.string().trim().max(254, tooLong).email(t("customers.validation.email")),
      ])
      .optional(),
    salutation: maybe(z.string().max(200, tooLong)),
    contactPerson: maybe(z.string().max(200, tooLong)),
    customerNumber: maybe(z.string().max(200, tooLong)),
    phone: maybe(z.string().regex(/^[0-9+()/. -]{5,30}$/, t("customers.validation.phone"))),
    vatId: maybe(z.string().max(20, tooLong)),
    taxNumber: maybe(
      z.string().regex(/^[0-9A-Za-z /.-]{5,30}$/, t("customers.validation.taxNumber")),
    ),
  });
}

/** One message per field, in the shape a form can render under its inputs. */
export function fieldError(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "");
    if (field && !out[field]) out[field] = issue.message;
  }
  return out;
}
