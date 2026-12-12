import { expect, type Page, test } from "@playwright/test";

const launcher = (page: Page) => page.locator("[data-widgo-launcher]");
const panel = (page: Page) => page.locator("[data-widgo-panel]");
const input = (page: Page) => page.locator("[data-widgo-input]");
const root = (page: Page) => page.locator("[data-widgo-root]");

async function openPanel(page: Page) {
  await launcher(page).click();
  await expect(panel(page)).toHaveAttribute("data-state", "open");
}

async function send(page: Page, text: string) {
  await input(page).fill(text);
  await input(page).press("Enter");
}

test.describe("widget", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("opens from the launcher and focuses the input", async ({ page, isMobile }) => {
    test.skip(isMobile, "focus is not moved on touch devices, to keep the keyboard closed");
    await openPanel(page);
    await expect(input(page)).toBeFocused();
  });

  test("streams a reply: thinking label, then text, then done", async ({ page }) => {
    await openPanel(page);
    await send(page, "hi");
    await expect(page.locator("[data-widgo-label]")).toHaveText("Searching schedules…");
    const reply = page.locator('[data-widgo-message][data-role="assistant"]');
    await expect(reply).toHaveAttribute("data-status", "done");
    await expect(reply).toContainText("City Hospital");
    await expect(root(page)).toHaveAttribute("data-status", "idle");
  });

  test("shows Retry when the adapter fails, and retry fails again", async ({ page }) => {
    await openPanel(page);
    await send(page, "fail");
    const retry = page.locator("[data-widgo-retry]");
    await expect(retry).toBeVisible();
    await expect(root(page)).toHaveAttribute("data-status", "error");
    await retry.click();
    await expect(retry).toBeVisible();
  });

  test("Esc closes the panel and returns focus to the launcher", async ({ page }) => {
    await openPanel(page);
    // Touch devices do not auto-focus the input; focus it so Esc has a target inside the panel.
    await input(page).focus();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveAttribute("data-state", "closed");
    await expect(panel(page)).not.toHaveAttribute("open", /.*/);
    await expect(launcher(page)).toBeFocused();
  });

  test("Close button closes the panel and returns focus to the launcher", async ({ page }) => {
    await openPanel(page);
    await page.locator("[data-widgo-close]").click();
    await expect(panel(page)).not.toHaveAttribute("open", /.*/);
    await expect(launcher(page)).toBeVisible();
    await expect(launcher(page)).toBeFocused();
  });

  test("Esc in a host-page input does not close the panel", async ({ page, isMobile }) => {
    test.skip(isMobile, "the fullscreen modal makes the host page inert");
    await openPanel(page);
    await page.locator("#host-input").focus();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveAttribute("data-state", "open");
  });

  test("fills the viewport on mobile with the launcher hidden", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile only");
    await openPanel(page);
    const viewport = page.viewportSize();
    if (!viewport) throw new Error("no viewport");
    await expect
      .poll(async () => (await panel(page).boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(viewport.height - 1);
    await expect
      .poll(async () => (await panel(page).boundingBox())?.width ?? 0)
      .toBeGreaterThanOrEqual(viewport.width - 1);
    await expect(launcher(page)).toBeHidden();
  });
});

test.describe("under hostile host CSS", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/hostile.html");
  });

  test("the launcher stays 56x56", async ({ page }) => {
    const box = await launcher(page).boundingBox();
    expect(box?.width).toBeCloseTo(56, 0);
    expect(box?.height).toBeCloseTo(56, 0);
  });

  test("the panel stays 380px wide", async ({ page, isMobile }) => {
    test.skip(isMobile, "the panel is fullscreen on mobile");
    await openPanel(page);
    await expect.poll(async () => (await panel(page).boundingBox())?.width).toBeCloseTo(380, 0);
  });
});
