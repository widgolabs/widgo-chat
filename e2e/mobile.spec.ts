import { expect, type Page, test } from "@playwright/test";

const panel = (page: Page) => page.locator("[data-widgo-panel]");
const header = (page: Page) => page.locator("[data-widgo-header]");
const close = (page: Page) => page.locator("[data-widgo-close]");
const composer = (page: Page) => page.locator("[data-widgo-composer]");

async function openPanel(page: Page) {
  await page.locator("[data-widgo-launcher]").click();
  await expect(panel(page)).toHaveAttribute("data-state", "open");
}

/** A host page long enough to scroll, so the panel opens from a scrolled document. */
async function scrollHost(page: Page) {
  await page.evaluate(() => {
    document.body.style.minHeight = "3000px";
    window.scrollTo(0, 800);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(800);
}

async function expectInViewport(page: Page, selector: string) {
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("no viewport");
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`no box for ${selector}`);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
  await expect(page.locator(selector)).toBeVisible();
}

test.describe("mobile panel from a scrolled page", () => {
  test.skip(({ isMobile }) => !isMobile, "the small-screen modes are mobile only");

  test("the default sheet keeps the header, close and composer in view", async ({ page }) => {
    await page.goto("/");
    await scrollHost(page);
    await openPanel(page);

    await expect(page.locator("[data-widgo-root]")).toHaveAttribute("data-mobile", "sheet");
    await expect(page.locator("[data-widgo-sheet-handle]")).toBeAttached();

    const viewport = page.viewportSize();
    if (!viewport) throw new Error("no viewport");
    // Docked below the top of the screen, leaving the host page visible above.
    await expect
      .poll(async () => (await panel(page).boundingBox())?.y ?? 0)
      .toBeGreaterThanOrEqual(40);

    await expectInViewport(page, "[data-widgo-header]");
    await expectInViewport(page, "[data-widgo-close]");
    await expectInViewport(page, "[data-widgo-composer]");

    const top = (await header(page).boundingBox())?.y ?? -1;
    expect(top).toBeGreaterThanOrEqual(0);
    expect(top).toBeLessThan(viewport.height);
  });

  test("fullscreen keeps the header, close and composer in view", async ({ page }) => {
    await page.goto("/?mobile=fullscreen");
    await scrollHost(page);
    await openPanel(page);

    await expect(page.locator("[data-widgo-root]")).toHaveAttribute("data-mobile", "fullscreen");
    const viewport = page.viewportSize();
    if (!viewport) throw new Error("no viewport");

    await expectInViewport(page, "[data-widgo-header]");
    await expectInViewport(page, "[data-widgo-close]");
    await expectInViewport(page, "[data-widgo-composer]");

    const top = (await header(page).boundingBox())?.y ?? -1;
    expect(top).toBeGreaterThanOrEqual(0);
    expect(top).toBeLessThan(viewport.height);

    await expect
      .poll(async () => (await panel(page).boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(viewport.height - 1);
    await expect
      .poll(async () => (await panel(page).boundingBox())?.width ?? 0)
      .toBeGreaterThanOrEqual(viewport.width - 1);
  });

  test("pins the page while open and restores the scroll offset on close", async ({ page }) => {
    await page.goto("/");
    await scrollHost(page);
    await openPanel(page);

    const pinned = await page.evaluate(() => ({
      position: document.body.style.position,
      top: document.body.style.top,
      y: window.scrollY,
    }));
    expect(pinned).toEqual({ position: "fixed", top: "-800px", y: 0 });

    await close(page).click();
    await expect(panel(page)).toHaveAttribute("data-state", "closed");
    await expect.poll(() => page.evaluate(() => document.body.style.position)).toBe("");
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(800);
  });

  test("follows a shrunken visual viewport and keeps the composer above the keys", async ({
    page,
  }) => {
    // A stand-in for the iOS keyboard: the visible area shrinks, the layout viewport does not.
    await page.addInitScript(() => {
      const viewport = new EventTarget() as unknown as VisualViewport;
      Object.defineProperties(viewport, {
        height: { value: 500, configurable: true },
        offsetTop: { value: 0, configurable: true },
        width: { value: 393, configurable: true },
      });
      Object.defineProperty(window, "visualViewport", { configurable: true, value: viewport });
      Object.defineProperty(window, "innerHeight", { configurable: true, value: 852 });
    });
    await page.goto("/");
    await openPanel(page);
    // The sheet slides up; measure it at rest, not mid-transition.
    await expect(panel(page)).toHaveCSS("transform", "none");

    const vars = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>("[data-widgo-panel]");
      return {
        height: el?.style.getPropertyValue("--widgo-vv-height"),
        top: el?.style.getPropertyValue("--widgo-vv-top"),
      };
    });
    expect(vars).toEqual({ height: "500px", top: "0px" });

    const sheet = await panel(page).boundingBox();
    if (!sheet) throw new Error("no sheet box");
    // The sheet is capped to the visible area (less the 48px top gap) and docks at its bottom.
    expect(sheet.height).toBeLessThanOrEqual(453);
    expect(sheet.height).toBeGreaterThan(300);
    expect(sheet.y).toBeGreaterThanOrEqual(40);
    expect(sheet.y + sheet.height).toBeLessThanOrEqual(501);
    await expect(composer(page)).toBeVisible();
    await expect(header(page)).toBeVisible();
    await expectInViewport(page, "[data-widgo-composer]");
  });
});
