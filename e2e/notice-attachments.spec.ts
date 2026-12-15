import { expect, type Page, test } from "@playwright/test";

const launcher = (page: Page) => page.locator("[data-widgo-launcher]");
const panel = (page: Page) => page.locator("[data-widgo-panel]");
const input = (page: Page) => page.locator("[data-widgo-input]");
const notice = (page: Page) => page.locator("[data-widgo-notice]");

async function openPanel(page: Page) {
  await launcher(page).click();
  await expect(panel(page)).toHaveAttribute("data-state", "open");
}

test.describe("notice and attachments", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("dismisses the notice and moves focus to the composer", async ({ page, isMobile }) => {
    test.skip(isMobile, "the composer is not focused on touch devices");
    await openPanel(page);
    await expect(notice(page)).toBeVisible();
    await page.locator("[data-widgo-notice-dismiss]").click();
    await expect(notice(page)).toHaveCount(0);
    await expect(input(page)).toBeFocused();
  });

  test("attaches a photo, previews it and sends it with the message", async ({ page }) => {
    await openPanel(page);
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    await page.locator('input[type="file"]').setInputFiles({
      name: "pixel.png",
      mimeType: "image/png",
      buffer: png,
    });
    await expect(page.locator("[data-widgo-attachments-preview] img")).toHaveCount(1);
    await input(page).fill("here is a photo");
    await input(page).press("Enter");
    const user = page.locator('[data-widgo-message][data-role="user"]');
    await expect(user.locator("[data-widgo-attachments] img")).toHaveCount(1);
    const reply = page.locator('[data-widgo-message][data-role="assistant"]');
    await expect(reply).toContainText("Got 1 photo");
    await expect(reply).toHaveAttribute("data-status", "done");
  });
});
