import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { resolvePracticeTask } from "@/kit/onboarding/resolve-practice-task";

import { buildPracticeTasks } from "./practice-tasks.ts";
import { INFO_ONLY_STAND_IN_STEP_IDS, STAND_IN_STEPS } from "./practice-stand-in-steps.ts";

const t = (key: string) => key;
const everyone = () => true;
const placeholders = { lastUploadedId: "doc-1" };
const allRoles = ["approver", "finalApprover", "payer", "commissionViewer"];
const standInInstructions = Object.fromEntries(
  [...Object.keys(STAND_IN_STEPS), ...INFO_ONLY_STAND_IN_STEP_IDS].map((id) => [id, "stand in"]),
);

describe("practice stand-ins", () => {
  const tasks = buildPracticeTasks(t, everyone);
  const roleGatedSteps = tasks.flatMap((task) =>
    task.steps
      .filter((step) => step.role && step.role !== "preparer")
      .map((step) => ({ taskId: task.id, step })),
  );

  it("finds the role-gated steps, so the checks below cannot pass by reading nothing", () => {
    assert.ok(roleGatedSteps.length >= 5);
  });

  it("gives every role-gated step a stand-in for a learner who lacks the role", () => {
    const withoutStandIn = roleGatedSteps
      .filter(
        ({ step }) =>
          STAND_IN_STEPS[step.id]?.role !== step.role &&
          !INFO_ONLY_STAND_IN_STEP_IDS.includes(step.id),
      )
      .map(({ taskId, step }) => `${taskId}: ${step.id} needs ${step.role}`);
    assert.deepEqual(withoutStandIn, []);
  });

  it("leaves no practice step waiting on a role the learner does not hold", () => {
    for (const task of tasks) {
      const resolved = resolvePracticeTask(task, placeholders, {
        userRoles: [],
        standInInstructions,
      });
      const blocked = resolved.steps.filter((step, index) => {
        const original = task.steps[index];
        const needsRole = original.role && original.role !== "preparer";
        return needsRole && step.type !== "info" && step.completionCondition !== null;
      });
      assert.deepEqual(
        blocked.map((step) => step.id),
        [],
        `${task.id} would block a learner with no roles`,
      );
    }
  });

  it("keeps the real step for a learner who holds every role", () => {
    for (const task of tasks) {
      const resolved = resolvePracticeTask(task, placeholders, {
        userRoles: allRoles,
        standInInstructions,
      });
      assert.deepEqual(
        resolved.steps.map((step) => step.type),
        task.steps.map((step) => step.type),
        task.id,
      );
    }
  });
});
