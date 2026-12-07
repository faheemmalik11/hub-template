import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { suggestBonuses } from "./bonuses.ts";
import type { BonusDealFacts, BonusRuleSettings } from "./bonuses.ts";

const settings: BonusRuleSettings = {
  handoverBonusAmountCents: 500_00,
  followUpAmountCents: 300_00,
  ownLeadSharePercent: 50,
  companyLeadSharePercent: 10,
  personnelFlatCents: 1_500_00,
  companyLeadDeductsCosts: true,
  referrerReducesBrokerBasis: false,
};

const facts: BonusDealFacts = {
  notarisedOn: "2026-09-08",
  invoicesCreated: true,
  ownLead: false,
  fromViewing: false,
  handledBy: "broker-1",
  acquiredBy: "broker-1",
  netCommissionCents: 15_000_00,
  costsCents: 500_00,
  costsClosed: true,
  allCommissionInvoicesPaid: true,
  referrerBonusCents: 0,
  commissionShareUserId: null,
  handoverBonusUserId: null,
};

describe("bonus suggestions", () => {
  test("a notarised sale earns the handover bonus once the commission is paid", () => {
    const [bonus] = suggestBonuses({ ...facts, costsClosed: false }, settings);
    assert.equal(bonus.type, "notary");
    assert.equal(bonus.state, "ready");
    assert.equal(bonus.amountCents, 500_00);
    assert.equal(bonus.earnedOn, "2026-09-08");
    assert.equal(bonus.brokerUserId, "broker-1");
  });

  test("the handover bonus waits for every commission invoice to be paid", () => {
    const [bonus] = suggestBonuses({ ...facts, allCommissionInvoicesPaid: false }, settings);
    assert.deepEqual(bonus.state === "waiting" && bonus.waitingFor, ["invoices_paid"]);
  });

  test("the handover bonus does not wait on closed costs", () => {
    const [bonus] = suggestBonuses({ ...facts, costsClosed: false }, settings);
    assert.equal(bonus.state, "ready");
  });

  test("an own lead earns half of what is left, and no handover bonus", () => {
    const bonuses = suggestBonuses({ ...facts, ownLead: true }, settings);
    assert.deepEqual(
      bonuses.map((bonus) => bonus.type),
      ["own_job_share"],
    );
    assert.equal(bonuses[0].amountCents, 6_500_00);
    assert.equal(bonuses[0].state, "ready");
  });

  test("the own-lead share waits for closed costs and paid invoices", () => {
    const [bonus] = suggestBonuses(
      { ...facts, ownLead: true, costsClosed: false, allCommissionInvoicesPaid: false },
      settings,
    );
    assert.deepEqual(bonus.state === "waiting" && bonus.waitingFor, [
      "costs_closed",
      "invoices_paid",
    ]);
    assert.equal(bonus.amountCents, 6_500_00);
  });

  test("an own lead with nothing left over earns nothing", () => {
    const [bonus] = suggestBonuses(
      { ...facts, ownLead: true, netCommissionCents: 1_800_00 },
      settings,
    );
    assert.equal(bonus.state, "no_remainder");
    assert.equal(bonus.amountCents, null);
  });

  test("a sale from a viewing adds the follow-up bonus", () => {
    const bonuses = suggestBonuses({ ...facts, fromViewing: true }, settings);
    assert.deepEqual(
      bonuses.map((bonus) => bonus.type),
      ["notary", "viewing_new_job"],
    );
    assert.equal(bonuses[1].amountCents, 300_00);
  });

  test("a company lead worked by another broker gives that broker ten percent", () => {
    const bonuses = suggestBonuses({ ...facts, acquiredBy: "broker-2" }, settings);
    const share = bonuses.find((bonus) => bonus.type === "company_lead_share");
    assert.equal(share?.brokerUserId, "broker-2");
    assert.equal(share?.amountCents, 1_450_00);
  });

  test("the ten percent can be taken on the commission before costs", () => {
    const bonuses = suggestBonuses(
      { ...facts, acquiredBy: "broker-2" },
      { ...settings, companyLeadDeductsCosts: false },
    );
    assert.equal(
      bonuses.find((bonus) => bonus.type === "company_lead_share")?.amountCents,
      1_500_00,
    );
  });

  test("a bonus with no broker named waits for one", () => {
    const [bonus] = suggestBonuses({ ...facts, handledBy: null, acquiredBy: null }, settings);
    assert.deepEqual(bonus.state === "waiting" && bonus.waitingFor, ["broker"]);
  });

  test("shares wait for the commission when it cannot be calculated yet", () => {
    const [bonus] = suggestBonuses({ ...facts, ownLead: true, netCommissionCents: null }, settings);
    assert.deepEqual(bonus.state === "waiting" && bonus.waitingFor, ["commission"]);
  });

  test("the referrer fee is taken off before the own-lead share, when the setting is on", () => {
    const [bonus] = suggestBonuses(
      { ...facts, ownLead: true, referrerBonusCents: 1_000_00 },
      { ...settings, referrerReducesBrokerBasis: true },
    );
    assert.equal(bonus.amountCents, 6_000_00);
    assert.deepEqual(
      bonus.breakdown.find((line) => line.label === "referrer"),
      { label: "referrer", cents: -1_000_00 },
    );
  });

  test("a referrer bonus is ignored if the setting is off, even though one exists", () => {
    const [bonus] = suggestBonuses(
      { ...facts, ownLead: true, referrerBonusCents: 1_000_00 },
      settings,
    );
    assert.equal(bonus.amountCents, 6_500_00);
    assert.equal(
      bonus.breakdown.some((line) => line.label === "referrer"),
      false,
    );
  });

  test("the referrer fee is taken off before the company-lead share too", () => {
    const bonuses = suggestBonuses(
      { ...facts, acquiredBy: "broker-2", referrerBonusCents: 1_000_00 },
      { ...settings, referrerReducesBrokerBasis: true },
    );
    assert.equal(
      bonuses.find((bonus) => bonus.type === "company_lead_share")?.amountCents,
      1_350_00,
    );
  });

  test("commissionShareUserId sends the own-lead share to someone other than the handler", () => {
    const [bonus] = suggestBonuses(
      { ...facts, ownLead: true, commissionShareUserId: "broker-3" },
      settings,
    );
    assert.equal(bonus.type, "own_job_share");
    assert.equal(bonus.brokerUserId, "broker-3");
  });

  test("commissionShareUserId sends the company-lead share to someone other than the acquirer", () => {
    const bonuses = suggestBonuses(
      { ...facts, acquiredBy: "broker-2", commissionShareUserId: "broker-3" },
      settings,
    );
    assert.equal(
      bonuses.find((bonus) => bonus.type === "company_lead_share")?.brokerUserId,
      "broker-3",
    );
  });

  test("handoverBonusUserId sends the handover bonus to someone other than the handler", () => {
    const [bonus] = suggestBonuses({ ...facts, handoverBonusUserId: "broker-4" }, settings);
    assert.equal(bonus.type, "notary");
    assert.equal(bonus.brokerUserId, "broker-4");
  });

  test("a deal with no override still falls back to handledBy/acquiredBy, unchanged", () => {
    const [bonus] = suggestBonuses(facts, settings);
    assert.equal(bonus.brokerUserId, "broker-1");
  });

  test("commissionShareModel fifty_percent_after_costs adds an own-lead share alongside the handover bonus, on a deal that is not ownLead", () => {
    const bonuses = suggestBonuses(
      {
        ...facts,
        commissionShareModel: "fifty_percent_after_costs",
        commissionShareUserId: "broker-3",
      },
      settings,
    );
    assert.deepEqual(bonuses.map((bonus) => bonus.type).sort(), ["notary", "own_job_share"]);
    const share = bonuses.find((bonus) => bonus.type === "own_job_share");
    assert.equal(share?.brokerUserId, "broker-3");
    assert.equal(share?.amountCents, 6_500_00);
  });

  test("commissionShareModel ten_percent_no_cost_deduction on an ownLead deal gives the company-lead math, and suppresses the handover bonus because ownLead is still true", () => {
    const bonuses = suggestBonuses(
      {
        ...facts,
        ownLead: true,
        commissionShareModel: "ten_percent_no_cost_deduction",
        commissionShareUserId: "broker-3",
      },
      { ...settings, companyLeadDeductsCosts: false },
    );
    assert.deepEqual(
      bonuses.map((bonus) => bonus.type),
      ["company_lead_share"],
    );
    assert.equal(bonuses[0].brokerUserId, "broker-3");
    assert.equal(bonuses[0].amountCents, 1_500_00);
  });

  test("commissionShareModel overrides which math applies even though ownLead/acquiredBy would have implied the other model", () => {
    // Same person handled and acquired (today implies no share bonus at all), but the CRM field
    // says this deal pays the ten-percent model anyway.
    const bonuses = suggestBonuses(
      {
        ...facts,
        commissionShareModel: "ten_percent_no_cost_deduction",
        commissionShareUserId: "broker-3",
      },
      settings,
    );
    const share = bonuses.find((bonus) => bonus.type === "company_lead_share");
    assert.ok(share, "expected a company_lead_share suggestion");
    assert.equal(share?.brokerUserId, "broker-3");
  });

  test("with no commissionShareModel, an own-lead deal still produces exactly one bonus, unchanged", () => {
    const bonuses = suggestBonuses({ ...facts, ownLead: true }, settings);
    assert.deepEqual(
      bonuses.map((bonus) => bonus.type),
      ["own_job_share"],
    );
  });

  test("commissionShareModel ten_percent_no_cost_deduction still finds a recipient when acquiredBy is empty, falling back to handledBy", () => {
    const bonuses = suggestBonuses(
      {
        ...facts,
        acquiredBy: null,
        commissionShareModel: "ten_percent_no_cost_deduction",
        commissionShareUserId: "broker-3",
      },
      settings,
    );
    const share = bonuses.find((bonus) => bonus.type === "company_lead_share");
    assert.equal(share?.brokerUserId, "broker-3");
    assert.notEqual(share?.state, "waiting");
  });

  test("an empty commissionShareUserId suppresses the share bonus entirely once the property is CRM-driven, per the client's own rule: 'an empty field means no share, the Betreuer does not step in'", () => {
    const bonuses = suggestBonuses(
      {
        ...facts,
        commissionShareModel: "ten_percent_no_cost_deduction",
        commissionShareUserId: null,
      },
      settings,
    );
    assert.equal(
      bonuses.some(
        (bonus) => bonus.type === "company_lead_share" || bonus.type === "own_job_share",
      ),
      false,
    );
  });

  test("an empty commissionShareUserId suppresses the own-lead share too, once CRM-driven", () => {
    const bonuses = suggestBonuses(
      {
        ...facts,
        ownLead: true,
        commissionShareModel: "fifty_percent_after_costs",
        commissionShareUserId: null,
      },
      settings,
    );
    assert.equal(
      bonuses.some((bonus) => bonus.type === "own_job_share"),
      false,
    );
  });

  test("the handover bonus is unaffected by an empty commissionShareUserId -- they are two separate CRM fields", () => {
    const bonuses = suggestBonuses(
      {
        ...facts,
        commissionShareModel: "ten_percent_no_cost_deduction",
        commissionShareUserId: null,
      },
      settings,
    );
    assert.ok(
      bonuses.some((bonus) => bonus.type === "notary"),
      "expected the handover bonus still",
    );
  });

  test("with no commissionShareModel at all, an empty commissionShareUserId still falls back to handledBy/acquiredBy, unchanged -- no CRM signal means the old derivation applies", () => {
    const bonuses = suggestBonuses({ ...facts, commissionShareUserId: null }, settings);
    assert.ok(
      bonuses.some((bonus) => bonus.type === "notary"),
      "expected the usual notary suggestion for a deal nobody has touched in the CRM yet",
    );
  });
});
