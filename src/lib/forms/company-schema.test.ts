import assert from "node:assert/strict";
import { test } from "node:test";
import { companySchema, fieldError } from "./company-schema.ts";

const t = (key: string) => key;

function errors(values: Record<string, unknown>) {
  const result = companySchema(t).safeParse({ code: "IMKO", name: "Muster GmbH", ...values });
  return result.success ? {} : fieldError(result.error);
}

test("a valid company passes", () => {
  assert.deepEqual(errors({}), {});
});

test("code and name are required", () => {
  assert.equal(errors({ code: "  " }).code, "companies.validation.code");
  assert.equal(errors({ name: "  " }).name, "companies.validation.name");
});

test("the code is letters and digits only, at most 16 characters", () => {
  assert.equal(errors({ code: "AB CD" }).code, "companies.validation.codeFormat");
  assert.equal(errors({ code: "AB-CD" }).code, "companies.validation.codeFormat");
  assert.equal(errors({ code: "A".repeat(17) }).code, "companies.validation.codeLength");
  assert.equal(errors({ code: "A".repeat(16) }).code, undefined);
});

test("the name is at most 200 characters", () => {
  assert.equal(errors({ name: "x".repeat(201) }).name, "companies.validation.nameLength");
  assert.equal(errors({ name: "x".repeat(200) }).name, undefined);
});
