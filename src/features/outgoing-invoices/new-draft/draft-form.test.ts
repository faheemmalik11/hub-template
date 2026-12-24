import { describe, test } from "node:test";
import assert from "node:assert/strict";

import {
  draftTotals,
  emptyLine,
  hasNegativeTotal,
  invalidHeaderFields,
  invalidLineFields,
  isCompleteLine,
  paymentTermDaysFrom,
  sanitizeAmountInput,
  sanitizeQuantityInput,
  toLineItems,
} from "./draft-form.ts";

const line = (patch: Partial<ReturnType<typeof emptyLine>>) => ({
  ...emptyLine(0, "pcs"),
  ...patch,
});

describe("draftTotals", () => {
  test("adds quantity times price with the line VAT", () => {
    const totals = draftTotals([
      line({ description: "a", quantity: "2", unitPriceNet: "100,00", vatRate: 19 }),
      line({ description: "b", quantity: "1", unitPriceNet: "50", vatRate: 0 }),
    ]);
    assert.deepEqual(totals, { net: 250, gross: 288 });
  });

  test("skips lines that are not numbers yet", () => {
    assert.deepEqual(draftTotals([line({ unitPriceNet: "" }), line({ quantity: "x" })]), {
      net: 0,
      gross: 0,
    });
  });

  test("rounds each line to cents", () => {
    const totals = draftTotals([line({ quantity: "3", unitPriceNet: "0,335", vatRate: 19 })]);
    assert.equal(totals.net, 1.01);
  });

  test("a credit line can make the total negative", () => {
    assert.equal(hasNegativeTotal([line({ unitPriceNet: "-10" })]), true);
    assert.equal(hasNegativeTotal([line({ unitPriceNet: "10" })]), false);
  });
});

describe("validation", () => {
  test("header needs company, customer and a real date", () => {
    const errors = invalidHeaderFields({
      companyId: "",
      customerId: "",
      voucherDate: "24.12.2026",
      paymentTermDays: "",
    });
    assert.deepEqual(Object.keys(errors).sort(), ["companyId", "customerId", "voucherDate"]);
  });

  test("payment term is optional but bounded", () => {
    assert.equal(paymentTermDaysFrom(""), null);
    assert.equal(paymentTermDaysFrom("14"), 14);
    assert.ok(Number.isNaN(paymentTermDaysFrom("366")));
    assert.ok(Number.isNaN(paymentTermDaysFrom("1.5")));
  });

  test("a line needs text, a positive quantity and a price", () => {
    assert.deepEqual(Object.keys(invalidLineFields(line({}))).sort(), [
      "description",
      "unitPriceNet",
    ]);
    assert.ok(
      invalidLineFields(line({ description: "x", quantity: "0", unitPriceNet: "1" })).quantity,
    );
    assert.equal(isCompleteLine(line({ description: "x", unitPriceNet: "1" })), true);
  });
});

describe("input helpers", () => {
  test("keep only digits and one comma", () => {
    assert.equal(sanitizeQuantityInput("1a2,3,4"), "12,34");
    assert.equal(sanitizeAmountInput("-1.250,5x"), "-1.250,5");
  });

  test("the request carries numbers and the default unit", () => {
    const [item] = toLineItems(
      [line({ description: " Work ", quantity: "2,5", unitName: " ", unitPriceNet: "1.250,00" })],
      "pcs",
    );
    assert.deepEqual(item, {
      description: "Work",
      quantity: 2.5,
      unitName: "pcs",
      unitPriceNet: 1250,
      vatRate: 19,
    });
  });

  test("a typed unit is sent as typed, trimmed", () => {
    const [item] = toLineItems([line({ unitName: " h " })], "pcs");
    assert.equal(item.unitName, "h");
  });
});
