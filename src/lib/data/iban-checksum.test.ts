import assert from "node:assert/strict";
import { test } from "node:test";
import { hasValidIbanChecksum } from "./iban-checksum.ts";

test("real IBANs pass, with spaces and in lower case", () => {
  assert.equal(hasValidIbanChecksum("DE89370400440532013000"), true);
  assert.equal(hasValidIbanChecksum("DE89 3704 0044 0532 0130 00"), true);
  assert.equal(hasValidIbanChecksum("de89370400440532013000"), true);
  assert.equal(hasValidIbanChecksum("GB82WEST12345698765432"), true);
  assert.equal(hasValidIbanChecksum("FR1420041010050500013M02606"), true);
});

test("a wrong digit, a wrong shape or no value fails", () => {
  assert.equal(hasValidIbanChecksum("DE89370400440532013001"), false);
  assert.equal(hasValidIbanChecksum("DE89 3704 0044 0532 0130 01"), false);
  assert.equal(hasValidIbanChecksum("DE89"), false);
  assert.equal(hasValidIbanChecksum("DE89370400440532013000 und DE89370400440532013000"), false);
  assert.equal(hasValidIbanChecksum(""), false);
  assert.equal(hasValidIbanChecksum(null), false);
  assert.equal(hasValidIbanChecksum(undefined), false);
});
