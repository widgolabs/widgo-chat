import { expect, type Page, test } from "@playwright/test";

const panel = (page: Page) => page.locator("[data-widgo-panel]");
const menu = (page: Page) => page.locator("[data-widgo-menu]");
const trigger = (page: Page) => page.locator("[data-widgo-menu-trigger]");
const input = (page: Page) => page.locator("[data-widgo-input]");

async function openPanel(page: Page) {
  await page.locator("[data-widgo-launcher]").click();
  await expect(panel(page)).toHaveAttribute("data-state", "open");
}

test.describe("header menu", () => {
  test("opens, moves with arrows and activates an item", async ({ page, isMobile }) => {
    test.skip(isMobile, "the menu and home are desktop flows");
    await page.goto("/?menu=1");
    await openPanel(page);

    await trigger(page).click();
    await expect(menu(page)).toBeVisible();
    await expect(page.locator("[data-widgo-menuitem]")).toHaveCount(3);
    await expect(page.locator("[data-widgo-menuitem]").first()).toBeFocused();
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");

    await page.evaluate(() => {
      (window as unknown as { chat: { push: (m: unknown) => void } }).chat.push({
        role: "user",
        content: "keep me?",
      });
    });
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("[data-widgo-menuitem]").nth(2)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(menu(page)).toHaveCount(0);
    await expect(page.locator("[data-widgo-message]")).toHaveCount(0);
  });

  test("Escape closes the menu and leaves the panel open", async ({ page, isMobile }) => {
    test.skip(isMobile, "the menu and home are desktop flows");
    await page.goto("/?menu=1");
    await openPanel(page);
    await trigger(page).click();
    await expect(menu(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveCount(0);
    await expect(panel(page)).toHaveAttribute("data-state", "open");
    await expect(trigger(page)).toBeFocused();
  });
});

test.describe("home", () => {
  test("starts a conversation, comes back, and loads one from the list", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the menu and home are desktop flows");
    await page.goto("/?home=1");
    await openPanel(page);
    await expect(page.locator("[data-widgo-home]")).toBeVisible();

    await page.getByRole("button", { name: /Start a conversation/ }).click();
    await expect(input(page)).toBeVisible();
    await expect(input(page)).toBeFocused();

    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.locator("[data-widgo-home]")).toBeVisible();

    await page.locator('[data-widgo-home-row="conversations"]').click();
    await expect(page.getByRole("list")).toBeVisible();
    await page.getByRole("button", { name: /Visiting hours/ }).click();
    await expect(page.locator("[data-widgo-message]").first()).toBeVisible();
    await expect(page.locator("[data-widgo-message]").first()).toContainText("visiting hours");
  });
});

test.describe("mobile sheet", () => {
  test("docks below the top of the screen and closes on a backdrop tap", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "the sheet is a small-screen mode");
    await page.goto("/");
    await expect(page.locator("[data-widgo-root]")).toHaveAttribute("data-mobile", "sheet");
    await openPanel(page);
    await expect(page.locator("[data-widgo-sheet-handle]")).toBeAttached();

    await expect
      .poll(async () => (await panel(page).boundingBox())?.y ?? 0)
      .toBeGreaterThanOrEqual(40);

    await page.touchscreen.tap(180, 20);
    await expect(panel(page)).toHaveAttribute("data-state", "closed");
  });
});
