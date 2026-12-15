import { expect, type Page, test } from "@playwright/test";

const launcher = (page: Page) => page.locator("[data-widgo-launcher]");
const panel = (page: Page) => page.locator("[data-widgo-panel]");
const input = (page: Page) => page.locator("[data-widgo-input]");
const reply = (page: Page) => page.locator('[data-widgo-message][data-role="assistant"]').last();
const root = (page: Page) => page.locator("[data-widgo-root]");

async function openPanel(page: Page) {
  await launcher(page).click();
  await expect(panel(page)).toHaveAttribute("data-state", "open");
}

async function ask(page: Page, text: string) {
  await input(page).fill(text);
  await input(page).press("Enter");
}

test.describe("reply motion", () => {
  test("exposes the chosen style and grows the bubble only once it has text", async ({ page }) => {
    await page.goto("/?reply=grow");
    await openPanel(page);
    await expect(root(page)).toHaveAttribute("data-reply-animation", "grow");
    await ask(page, "hi");
    // The bubble only exists once text arrives; the thinking status is not a full-size box.
    await expect(reply(page)).toHaveAttribute("data-bubble", "");
    await expect(reply(page)).toHaveAttribute("data-reply-in", "");
    await expect(reply(page)).toContainText("City Hospital");
  });

  test("types out the text behind the stream and never past it", async ({ page, isMobile }) => {
    await page.goto("/?reply=typewriter");
    await openPanel(page);
    await expect(root(page)).toHaveAttribute("data-reply-animation", "typewriter");
    await ask(page, "hi");
    // The mobile emulator can finish the short scripted reply before a poll sees "streaming".
    if (!isMobile) {
      await expect(reply(page)).toHaveAttribute("data-status", "streaming");
      const early = await reply(page).evaluate((el) => el.textContent?.length ?? 0);
      await page.waitForTimeout(400);
      const later = await reply(page).evaluate((el) => el.textContent?.length ?? 0);
      expect(later).toBeGreaterThan(early);
    }
    await expect(reply(page)).toHaveAttribute("data-status", "done");
    // The catch-up finishes with the full reply, not a truncated one.
    await expect
      .poll(() => reply(page).evaluate((el) => el.textContent ?? ""))
      .toContain("visitor guide");
  });

  test("keeps the same element from typing dots to reply in the bubble style", async ({ page }) => {
    await page.goto("/?think=bubble&slow");
    await openPanel(page);
    await ask(page, "hi");
    const bubble = reply(page);
    await expect(bubble).toHaveAttribute("data-bubble", "");
    await expect(bubble.locator("[data-widgo-thinking][data-thinking='bubble']")).toHaveCount(1);
    await bubble.evaluate((el) => el.setAttribute("data-kept", "yes"));
    await expect(bubble).toHaveAttribute("data-status", "streaming", { timeout: 40_000 });
    const kept = page.locator('[data-widgo-message][data-role="assistant"][data-kept="yes"]');
    await expect(kept).toHaveCount(1);
    await expect(kept.locator("[data-widgo-thinking]")).toHaveCount(0);
    await expect(kept).not.toBeEmpty();
  });

  test("none shows the text without a chunk node", async ({ page }) => {
    await page.goto("/?reply=none");
    await openPanel(page);
    await ask(page, "hi");
    await expect(reply(page)).toHaveAttribute("data-status", "done");
    await expect(page.locator("[data-widgo-chunk]")).toHaveCount(0);
  });
});
