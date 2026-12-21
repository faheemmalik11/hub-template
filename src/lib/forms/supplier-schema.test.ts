import assert from "node:assert/strict";
import { test } from "node:test";
import { fieldError, supplierSchema } from "./supplier-schema.ts";

const t = (key: string) => key;

function errors(values: Record<string, unknown>) {
  const result = supplierSchema(t).safeParse({ name: "Muster GmbH", ...values });
  return result.success ? {} : fieldError(result.error);
}

test("only the name is required", () => {
  assert.deepEqual(errors({}), {});
  assert.equal(errors({ name: "" }).name, "suppliers.validation.name");
  assert.equal(errors({ name: "   " }).name, "suppliers.validation.name");
});

test("untouched optional fields may be missing or empty", () => {
  assert.deepEqual(
    errors({ address: "", vat_id: "", phone: "", email: "", contact_person: "", trade: "" }),
    {},
  );
});

test("a space-only phone counts as empty", () => {
  assert.equal(errors({ phone: "   " }).phone, undefined);
});

test("limits: name 200, address 500, vat id 30, contact 200, trade 200", () => {
  assert.equal(errors({ name: "x".repeat(201) }).name, "suppliers.validation.tooLong");
  assert.equal(errors({ name: "x".repeat(200) }).name, undefined);
  assert.equal(errors({ address: "x".repeat(501) }).address, "suppliers.validation.tooLong");
  assert.equal(errors({ address: "x".repeat(500) }).address, undefined);
  assert.equal(errors({ vat_id: "x".repeat(31) }).vat_id, "suppliers.validation.tooLong");
  assert.equal(
    errors({ contact_person: "x".repeat(201) }).contact_person,
    "suppliers.validation.tooLong",
  );
  assert.equal(errors({ trade: "x".repeat(201) }).trade, "suppliers.validation.tooLong");
});

test("phone and email shapes", () => {
  assert.equal(errors({ phone: "+49 40 123456" }).phone, undefined);
  assert.equal(errors({ phone: "abc" }).phone, "suppliers.validation.phone");
  assert.equal(errors({ email: "a@b.de" }).email, undefined);
  assert.equal(errors({ email: "not-an-email" }).email, "suppliers.validation.email");
});
