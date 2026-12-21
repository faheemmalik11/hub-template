import assert from "node:assert/strict";
import { test } from "node:test";
import { dealFormErrors, isRealDate } from "./commission-deal-schema.ts";
import type { DealForm } from "../../components/commission/deal-form.ts";

const t = (key: string) => key;

function emptySide() {
  return { enabled: true, feeKind: "percent" as const, rate: "", amount: "", parties: [] };
}

function form(patch: Partial<DealForm> = {}): DealForm {
  return {
    companyId: null,
    notarisedOn: "",
    purchasePrice: "",
    purchasePriceDueDate: "",
    vatRate: "19",
    note: "",
    acquiredBy: null,
    handledBy: null,
    ownLead: false,
    fromViewing: false,
    referrerCustomerId: null,
    costsClosed: false,
    readyForBookkeeping: false,
    costs: [],
    buyer: emptySide(),
    seller: emptySide(),
    ...patch,
  };
}

const party = (patch: object) => ({
  customerId: "c1",
  share: "",
  discount: "",
  discountReason: "",
  ...patch,
});

test("an empty form has no errors, because missing values are the problem list's job", () => {
  assert.deepEqual(dealFormErrors(form(), t), {});
});

test("dates must be real and inside 2000 to 2100", () => {
  assert.equal(isRealDate("2026-02-28"), true);
  assert.equal(isRealDate("2026-02-30"), false);
  assert.equal(isRealDate("1999-12-31"), false);
  assert.equal(isRealDate("2101-01-01"), false);
  assert.ok(dealFormErrors(form({ notarisedOn: "2026-13-01" }), t).notarisedOn);
  assert.deepEqual(dealFormErrors(form({ notarisedOn: "2026-05-04" }), t), {});
});

test("the price due date cannot come before the notary date", () => {
  const bad = form({ notarisedOn: "2026-05-04", purchasePriceDueDate: "2026-05-03" });
  assert.ok(dealFormErrors(bad, t).purchasePriceDueDate);
  const good = form({ notarisedOn: "2026-05-04", purchasePriceDueDate: "2026-05-04" });
  assert.deepEqual(dealFormErrors(good, t), {});
});

test("the purchase price is above 0, at most 1 billion and has two decimals at most", () => {
  assert.deepEqual(dealFormErrors(form({ purchasePrice: "610.000,50" }), t), {});
  assert.ok(dealFormErrors(form({ purchasePrice: "0" }), t).purchasePrice);
  assert.ok(dealFormErrors(form({ purchasePrice: "1.000.000.001" }), t).purchasePrice);
  assert.ok(dealFormErrors(form({ purchasePrice: "100,555" }), t).purchasePrice);
  assert.ok(dealFormErrors(form({ purchasePrice: "," }), t).purchasePrice);
});

test("the VAT rate is 0 to 100", () => {
  assert.deepEqual(dealFormErrors(form({ vatRate: "0" }), t), {});
  assert.deepEqual(dealFormErrors(form({ vatRate: "19" }), t), {});
  assert.ok(dealFormErrors(form({ vatRate: "101" }), t).vatRate);
  assert.ok(dealFormErrors(form({ vatRate: "19,1234" }), t).vatRate);
});

test("a percent fee is above 0 and at most 100, a fixed fee is above 0", () => {
  const percent = (rate: string) => form({ buyer: { ...emptySide(), rate } });
  assert.deepEqual(dealFormErrors(percent("3,57"), t), {});
  assert.ok(dealFormErrors(percent("0"), t)["buyer.rate"]);
  assert.ok(dealFormErrors(percent("100,5"), t)["buyer.rate"]);
  const fixed = (amount: string) => form({ seller: { ...emptySide(), feeKind: "fixed", amount } });
  assert.deepEqual(dealFormErrors(fixed("5000"), t), {});
  assert.ok(dealFormErrors(fixed("0"), t)["seller.amount"]);
});

test("a rate typed on the unused fee kind is ignored", () => {
  const f = form({ buyer: { ...emptySide(), feeKind: "fixed", rate: "999" } });
  assert.deepEqual(dealFormErrors(f, t), {});
});

test("a disabled side is not checked", () => {
  const f = form({ buyer: { ...emptySide(), enabled: false, rate: "999" } });
  assert.deepEqual(dealFormErrors(f, t), {});
});

test("shares are above 0 and at most 100, discounts are 0 or more", () => {
  const withParty = (patch: object) => form({ buyer: { ...emptySide(), parties: [party(patch)] } });
  assert.deepEqual(dealFormErrors(withParty({ share: "50", discount: "0" }), t), {});
  assert.ok(dealFormErrors(withParty({ share: "0" }), t)["buyer.parties.0.share"]);
  assert.ok(dealFormErrors(withParty({ share: "100,1" }), t)["buyer.parties.0.share"]);
  assert.ok(dealFormErrors(withParty({ discount: "1,234" }), t)["buyer.parties.0.discount"]);
  assert.ok(
    dealFormErrors(withParty({ discountReason: "x".repeat(501) }), t)[
      "buyer.parties.0.discountReason"
    ],
  );
});

test("the note and the cost fields have length and amount limits", () => {
  assert.ok(dealFormErrors(form({ note: "x".repeat(2001) }), t).note);
  const cost = (patch: object) =>
    form({ costs: [{ kind: "other", description: "", amount: "10", incurredOn: "", ...patch }] });
  assert.deepEqual(dealFormErrors(cost({}), t), {});
  assert.ok(dealFormErrors(cost({ amount: "0" }), t)["costs.0.amount"]);
  assert.ok(dealFormErrors(cost({ description: "x".repeat(201) }), t)["costs.0.description"]);
  assert.ok(dealFormErrors(cost({ incurredOn: "2026-99-99" }), t)["costs.0.incurredOn"]);
});

test("every error is the message key the caller passed in", () => {
  const errors = dealFormErrors(form({ purchasePrice: "0" }), t);
  assert.equal(errors.purchasePrice, "commissionDeals.validation.priceRange");
});
