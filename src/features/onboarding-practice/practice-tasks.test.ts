import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildPracticeTasks } from "./practice-tasks.ts";

const t = (key: string) => key;

describe("buildPracticeTasks", () => {
  it("includes the payment file task when the page is switched on and the role can build one", () => {
    const tasks = buildPracticeTasks(t, () => true);
    assert.ok(tasks.some((task) => task.id === "payment-file"));
  });

  it("excludes the payment file task when the payment file page is switched off", () => {
    const can = (permission: string) => permission !== "page.payment_file";
    const tasks = buildPracticeTasks(t, can);
    assert.ok(!tasks.some((task) => task.id === "payment-file"));
  });

  it("excludes the payment file task for a role that can see the page but cannot build a payment file", () => {
    const can = (permission: string) => permission !== "payments.write";
    const tasks = buildPracticeTasks(t, can);
    assert.ok(!tasks.some((task) => task.id === "payment-file"));
  });

  it("excludes the commission task when the commissions page is switched off", () => {
    const can = (permission: string) => permission !== "page.commission_deals";
    const tasks = buildPracticeTasks(t, can);
    assert.equal(
      tasks.some((task) => task.id === "commission-deal"),
      false,
    );
  });

  it("excludes the commission task for a role that cannot submit a deal", () => {
    const can = (permission: string) => permission !== "deals.submit";
    const tasks = buildPracticeTasks(t, can);
    assert.equal(
      tasks.some((task) => task.id === "commission-deal"),
      false,
    );
  });
});
