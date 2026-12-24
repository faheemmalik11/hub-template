import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { documentOutcome, newestDemoDocumentId, offeredPracticeIds, signIn } from "./local-hub";

const SAMPLE_INVOICE = resolve("public/seed/sample-invoice.pdf");
const STEP_PAUSE_MS = 1_500;

test.describe("process an invoice, from upload to paid", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test.afterEach(async ({ page }) => {
    await page.goto("/");
    const endMode = page.getByRole("button", { name: "End practice mode" });
    if (await endMode.isVisible().catch(() => false)) await endMode.click();
  });

  test("a learner who can approve and pay reaches All done", async ({ page }) => {
    test.skip(
      !(await offeredPracticeIds()).includes("process-an-invoice"),
      "this practice is not offered on this hub",
    );

    await page.goto("/onboarding-tour/process-an-invoice");
    const startAgain = page.getByRole("button", { name: "Start again" });
    const start = page.getByRole("button", { name: "Start the practice" });
    await start.or(startAgain).click();

    await page
      .getByRole("link", { name: "Upload document" })
      .or(page.getByRole("button", { name: "Upload document" }))
      .first()
      .click();
    await page.locator('input[type="file"]').setInputFiles(SAMPLE_INVOICE);
    await page.getByRole("button", { name: /^Upload 1/ }).click();

    await expect(page.getByText("Document uploaded.").first()).toBeVisible();
    const uploadedId = await newestDemoDocumentId();
    await page.locator(`[data-tour="invoice-row-${uploadedId}"]`).first().dispatchEvent("click");

    const amounts = page.locator('[data-tour="invoice-detail-amounts"]');
    await amounts.getByRole("button").first().dispatchEvent("click");
    const gross = amounts.locator('dt:has-text("Gross amount") + dd input');
    await gross.fill("250");
    await amounts.getByRole("button", { name: /save/i }).dispatchEvent("click");
    await expect(page.getByText("Saved.").first()).toBeVisible();

    for (const marker of ["invoice-detail-company", "invoice-detail-property"]) {
      await expect(async () => {
        await page.locator(`[data-tour="${marker}"]`).click({ force: true });
        await page
          .getByRole("option", { name: /^DEMO-/ })
          .first()
          .dispatchEvent("click", undefined, { timeout: 4_000 });
      }).toPass({ timeout: 30_000 });
    }
    await page.locator('[data-tour="confirmation-card-confirm"]').dispatchEvent("click");
    await expect(page.getByText("Saved.").first()).toBeVisible();

    const inReview = page.locator('[data-tour="workflow-step-in_review"]');
    await expect(inReview).toBeEnabled();
    await inReview.hover();
    await inReview.click();
    await page.waitForTimeout(STEP_PAUSE_MS);
    const finalApproval = page.locator('[data-tour="workflow-step-approved_final"]');
    await expect(finalApproval).toBeEnabled();
    await finalApproval.hover();
    await finalApproval.click();

    const done = page.getByRole("dialog").getByText("All done!");
    for (let attempt = 0; attempt < 4 && !(await done.isVisible()); attempt++) {
      await page.waitForTimeout(STEP_PAUSE_MS);
      const paymentTab = page.getByRole("tab", { name: "Payment & reconciliation" });
      const asksForPaymentTab = await page
        .getByRole("dialog")
        .getByText(/Payment & reconciliation.{0,3} tab to see it/)
        .isVisible()
        .catch(() => false);
      if (asksForPaymentTab) await paymentTab.click({ force: true });
      const next = page.getByRole("button", { name: "Next step" }).last();
      if (await next.isEnabled({ timeout: 1_000 }).catch(() => false))
        await next.dispatchEvent("click");
    }
    await expect(done).toBeVisible();
    const outcome = await documentOutcome(uploadedId);
    expect(outcome.workflow_status).toBe("paid");
    expect(outcome.paid_at).not.toBeNull();
    await page.getByRole("button", { name: "Exit the practice" }).click();
  });
});
