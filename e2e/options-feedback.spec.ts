import { expect, type Page, test } from "@playwright/test";

const launcher = (page: Page) => page.locator("[data-widgo-launcher]");
const panel = (page: Page) => page.locator("[data-widgo-panel]");
const input = (page: Page) => page.locator("[data-widgo-input]");
const reply = (page: Page) => page.locator('[data-widgo-message][data-role="assistant"]').last();
const user = (page: Page) => page.locator('[data-widgo-message][data-role="user"]').last();

async function openPanel(page: Page) {
  await launcher(page).click();
  await expect(panel(page)).toHaveAttribute("data-state", "open");
}

async function ask(page: Page, text: string) {
  await input(page).fill(text);
  await input(page).press("Enter");
}

test.describe("reply options and feedback", () => {
  test("answers 'help' with three options and sends the chosen value", async ({ page }) => {
    await page.goto("/");
    await openPanel(page);
    await ask(page, "help");
    await expect(reply(page)).toHaveAttribute("data-status", "done");

    const options = reply(page).locator("[data-widgo-option]");
    await expect(options).toHaveCount(3);
    await expect(options.first()).toBeEnabled();
    await expect(options.first()).toContainText("Track an order");

    await reply(page).getByRole("button", { name: "Talk to a person" }).click();
    await expect(user(page)).toHaveText("human");
    // The chosen option is remembered but the old reply's choices are now inert.
    const oldReply = page
      .locator('[data-widgo-message][data-role="assistant"]')
      .filter({ hasText: "Here is what I can help with." });
    await expect(oldReply.locator('[data-widgo-option][aria-pressed="true"]')).toHaveCount(1);
    await expect(oldReply.locator("[data-widgo-option]").first()).toBeDisabled();
  });

  test("records a verdict and clears it when pressed again", async ({ page }) => {
    await page.goto("/?fb=1");
    await openPanel(page);
    await ask(page, "hi");
    await expect(reply(page)).toHaveAttribute("data-status", "done");

    const helpful = reply(page).getByRole("button", { name: "Helpful", exact: true });
    const notHelpful = reply(page).getByRole("button", { name: "Not helpful", exact: true });
    await expect(helpful).toHaveAttribute("aria-pressed", "false");

    await reply(page).hover();
    await helpful.click();
    await expect(helpful).toHaveAttribute("aria-pressed", "true");
    await expect(notHelpful).toHaveAttribute("aria-pressed", "false");

    await notHelpful.click();
    await expect(notHelpful).toHaveAttribute("aria-pressed", "true");
    await expect(helpful).toHaveAttribute("aria-pressed", "false");

    await notHelpful.click();
    await expect(notHelpful).toHaveAttribute("aria-pressed", "false");
  });
});
