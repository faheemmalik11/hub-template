import assert from "node:assert/strict";
import { test } from "node:test";
import { customerSchema, fieldError } from "./customer-schema.ts";

const t = (key: string) => key;
const schema = customerSchema(t, { addressRequired: false }).omit({ companyId: true });

function errors(values: Record<string, unknown>) {
  const result = schema.safeParse({ name: "Muster GmbH", ...values });
  return result.success ? {} : fieldError(result.error);
}

test("a name is required and spaces do not count", () => {
  assert.equal(errors({ name: "" }).name, "customers.validation.name");
  assert.equal(errors({ name: "   " }).name, "customers.validation.name");
  assert.deepEqual(errors({}), {});
});

test("a name longer than 200 characters is refused, exactly 200 is accepted", () => {
  assert.equal(errors({ name: "x".repeat(201) }).name, "customers.validation.tooLong");
  assert.equal(errors({ name: "x".repeat(200) }).name, undefined);
});

test("padding is trimmed before the length is checked", () => {
  assert.equal(errors({ name: `  ${"x".repeat(200)}  ` }).name, undefined);
});

test("postcodes allow foreign formats and refuse junk", () => {
  for (const ok of ["20095", "CH-8001", "SW1A 1AA", ""])
    assert.equal(errors({ addressZip: ok }).addressZip, undefined, ok);
  for (const bad of ["1", "12", "x@y", "123456789012"])
    assert.equal(errors({ addressZip: bad }).addressZip, "customers.validation.zip", bad);
});

test("phone numbers allow common separators and refuse letters", () => {
  for (const ok of ["+49 40 123456", "040/123456", "(040) 123-456", ""])
    assert.equal(errors({ phone: ok }).phone, undefined, ok);
  for (const bad of ["abc", "12", "call me"])
    assert.equal(errors({ phone: bad }).phone, "customers.validation.phone", bad);
});

test("tax numbers allow slashes and refuse short or odd values", () => {
  for (const ok of ["12/345/67890", "DE123456789", ""])
    assert.equal(errors({ taxNumber: ok }).taxNumber, undefined, ok);
  for (const bad of ["x", "12", "12@345"])
    assert.equal(errors({ taxNumber: bad }).taxNumber, "customers.validation.taxNumber", bad);
});

test("email must look like an address and stay under 255 characters", () => {
  assert.equal(errors({ email: "" }).email, undefined);
  assert.equal(errors({ email: "name@firma.de" }).email, undefined);
  assert.equal(errors({ email: "not-an-email" }).email, "customers.validation.email");
  assert.ok(errors({ email: `${"a".repeat(250)}@b.de` }).email);
});

test("one message per field, the first problem wins", () => {
  const found = errors({ name: "", addressZip: "1", phone: "abc", email: "nope", taxNumber: "x" });
  assert.deepEqual(Object.keys(found).sort(), [
    "addressZip",
    "email",
    "name",
    "phone",
    "taxNumber",
  ]);
});
