import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  isPracticeAvailable,
  isPracticeRouteAvailable,
  PRACTICE_REQUIRED_KEYS,
} from "./practice-availability.ts";

const everything = () => true;
const everythingExcept = (key: string) => (permission: string) => permission !== key;

describe("practice availability", () => {
  it("offers every practice when every switch is on", () => {
    for (const practiceId of Object.keys(PRACTICE_REQUIRED_KEYS)) {
      assert.equal(isPracticeAvailable(practiceId, everything), true, practiceId);
    }
  });

  it("hides a practice when any one key it needs is off", () => {
    for (const [practiceId, keys] of Object.entries(PRACTICE_REQUIRED_KEYS)) {
      for (const key of keys) {
        assert.equal(
          isPracticeAvailable(practiceId, everythingExcept(key)),
          false,
          `${practiceId} without ${key}`,
        );
      }
    }
  });

  it("hides a practice nobody has defined", () => {
    assert.equal(isPracticeAvailable("unknown-practice", everything), false);
  });

  it("hides the invoice practice for a hub without incoming invoices", () => {
    assert.equal(
      isPracticeRouteAvailable(
        "/onboarding-tour/process-an-invoice",
        everythingExcept("page.incoming_invoices"),
      ),
      false,
    );
  });

  it("leaves routes that are not practices alone", () => {
    assert.equal(
      isPracticeRouteAvailable("/profile", () => false),
      true,
    );
  });
});
