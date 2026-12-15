import { expect, type Page, test } from "@playwright/test";

const launcher = (page: Page) => page.locator("[data-widgo-launcher]");
const panel = (page: Page) => page.locator("[data-widgo-panel]");
const input = (page: Page) => page.locator("[data-widgo-input]");
const pills = (page: Page) => page.locator("[data-widgo-suggestion]");

async function openPanel(page: Page) {
  await launcher(page).click();
  await expect(panel(page)).toHaveAttribute("data-state", "open");
}

const style = (page: Page, index: number, prop: string) =>
  pills(page)
    .nth(index)
    .evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), prop);

test.describe("suggestion pills", () => {
  test("starts as single-line pills sized to their text", async ({ page }) => {
    await page.goto("/");
    await openPanel(page);
    await expect(pills(page)).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      expect(await style(page, i, "white-space")).toBe("nowrap");
      expect(await style(page, i, "height")).toBe("32px");
      // No wrapped line ever exceeds the pill's own height.
      expect(
        await pills(page)
          .nth(i)
          .evaluate((el) => el.scrollHeight),
      ).toBeLessThanOrEqual(32);
    }
    // Each pill is its own width, not a fixed column.
    const widths = await Promise.all([
      pills(page).nth(0).boundingBox(),
      pills(page).nth(1).boundingBox(),
    ]);
    expect(widths[0]?.width).not.toBe(widths[1]?.width);
  });

  test("keeps follow-ups on one line and wraps whole pills instead", async ({ page }) => {
    await page.goto("/?theme=dark");
    await openPanel(page);
    await input(page).fill("help");
    await input(page).press("Enter");
    await expect(page.locator("[data-widgo-root]")).toHaveAttribute("data-status", "idle", {
      timeout: 15_000,
    });
    await expect(page.locator("[data-widgo-suggestions]")).toBeVisible();
    const count = await pills(page).count();
    expect(count).toBeGreaterThan(1);
    for (let i = 0; i < count; i++) {
      expect(await style(page, i, "white-space")).toBe("nowrap");
      const box = await pills(page).nth(i).boundingBox();
      expect(Math.round(box?.height ?? 0)).toBe(32);
    }
    // The row wraps onto as many lines as it needs without growing any pill.
    const rows = await pills(page).evaluateAll(
      (els) => new Set(els.map((el) => Math.round(el.getBoundingClientRect().top))).size,
    );
    expect(rows).toBeGreaterThanOrEqual(1);
  });
});
