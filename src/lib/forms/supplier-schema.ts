import { z } from "zod";

export function supplierSchema(t: (key: string) => string) {
  const tooLong = t("suppliers.validation.tooLong");
  const maybe = <T extends z.ZodTypeAny>(field: T) =>
    z
      .preprocess((v) => (typeof v === "string" ? v.trim() : v), z.union([z.literal(""), field]))
      .optional();
  return z.object({
    name: z.string().trim().min(1, t("suppliers.validation.name")).max(200, tooLong),
    address: maybe(z.string().max(500, tooLong)),
    vat_id: maybe(z.string().max(30, tooLong)),
    phone: maybe(z.string().regex(/^[0-9+()/. -]{5,30}$/, t("suppliers.validation.phone"))),
    email: maybe(z.string().max(254, tooLong).email(t("suppliers.validation.email"))),
    contact_person: maybe(z.string().max(200, tooLong)),
    trade: maybe(z.string().max(200, tooLong)),
  });
}

export { fieldError } from "./customer-schema";
