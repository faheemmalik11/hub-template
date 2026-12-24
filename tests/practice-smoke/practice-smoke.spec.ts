import { expect, test } from "@playwright/test";

import { PRACTICE_REQUIRED_KEYS } from "../../src/features/onboarding-practice/practice-availability";

import { offeredPracticeIds, signIn } from "./local-hub";

test.describe("practice exercises start on this hub", () => {
  let offered: string[] = [];

  test.beforeAll(async () => {
    offered = await offeredPracticeIds();
  });

  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test.afterEach(async ({ page }) => {
    await page.goto("/");
    const endMode = page.getByRole("button", { name: "End practice mode" });
    if (await endMode.isVisible().catch(() => false)) await endMode.click();
  });

  for (const practiceId of Object.keys(PRACTICE_REQUIRED_KEYS)) {
    test(`${practiceId}: starts, shows its first step, and can be left`, async ({ page }) => {
      test.skip(!offered.includes(practiceId), `${practiceId} is not offered on this hub`);

      await page.goto(`/onboarding-tour/${practiceId}`);
      const startAgain = page.getByRole("button", { name: "Start again" });
      const start = page.getByRole("button", { name: "Start the practice" });
      await expect(start.or(startAgain)).toBeVisible();
      await start.or(startAgain).click();

      await expect(page.getByText(/Step 1 of \d+/).first()).toBeVisible();
      await expect(page.getByText("No access to this page")).toHaveCount(0);
      await expect(page.getByText("Page not found")).toHaveCount(0);

      await page.getByRole("button", { name: "Pause the practice" }).first().click();
    });
  }

  test("a practice that is not offered is not reachable", async ({ page }) => {
    const hidden = Object.keys(PRACTICE_REQUIRED_KEYS).filter((id) => !offered.includes(id));
    test.skip(hidden.length === 0, "every practice is offered on this hub");

    await page.goto(`/onboarding-tour/${hidden[0]}`);
    await expect(
      page.getByText(/No access to this page|Kein Zugriff auf diese Seite/),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Start the practice|Übung starten/ }),
    ).toHaveCount(0);
  });
});
