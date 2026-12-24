import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { stepIndexAfterReload, validatePracticeProgress } from "./practice-progress.ts";

const progress = { stepIndex: 3, uploadedIds: ["a", "b"] };

describe("validatePracticeProgress", () => {
  it("rejects missing progress", () => {
    assert.equal(validatePracticeProgress(null, 10, null), null);
  });

  it("rejects a step beyond the start without any uploaded record", () => {
    assert.equal(validatePracticeProgress({ stepIndex: 4, uploadedIds: [] }, 10, null), null);
  });

  it("clamps the step index into the task", () => {
    assert.equal(
      validatePracticeProgress({ stepIndex: 99, uploadedIds: ["a"] }, 10, null)?.stepIndex,
      10,
    );
    assert.equal(
      validatePracticeProgress({ stepIndex: -2, uploadedIds: ["a"] }, 10, null)?.stepIndex,
      0,
    );
  });

  it("rejects a step index that is not a whole number", () => {
    assert.equal(validatePracticeProgress({ stepIndex: 1.5, uploadedIds: ["a"] }, 10, null), null);
  });

  it("rejects progress whose latest record no longer exists", () => {
    assert.equal(validatePracticeProgress(progress, 10, ["a"]), null);
  });

  it("keeps only the records that still exist", () => {
    assert.deepEqual(validatePracticeProgress(progress, 10, ["b"]), {
      stepIndex: 3,
      uploadedIds: ["b"],
    });
  });

  it("accepts structurally valid progress when records cannot be checked yet", () => {
    assert.deepEqual(validatePracticeProgress(progress, 10, null), progress);
  });
});

describe("stepIndexAfterReload", () => {
  const steps = [
    { id: "first" },
    { id: "second", reloadResumesAtStepId: "first" },
    { id: "third", reloadResumesAtStepId: "second" },
    { id: "fourth" },
    { id: "fifth", reloadResumesAtStepId: "missing" },
    { id: "sixth", reloadResumesAtStepId: "sixth" },
  ];

  it("keeps a step that has no resume point", () => {
    assert.equal(stepIndexAfterReload(steps, 3), 3);
  });

  it("goes back to the named step", () => {
    assert.equal(stepIndexAfterReload(steps, 1), 0);
    assert.equal(stepIndexAfterReload(steps, 2), 1);
  });

  it("keeps the step when the named step does not exist or is not earlier", () => {
    assert.equal(stepIndexAfterReload(steps, 4), 4);
    assert.equal(stepIndexAfterReload(steps, 5), 5);
  });

  it("keeps an index past the last step", () => {
    assert.equal(stepIndexAfterReload(steps, 6), 6);
  });
});
