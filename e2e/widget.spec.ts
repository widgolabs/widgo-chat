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
    await expect(page.locator("[data-widgo-label]:not([data-leaving])")).toHaveText(
      "Searching schedules…",
    );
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
    test.skip(isMobile, "the modal makes the host page inert");
    await openPanel(page);
    await page.locator("#host-input").focus();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveAttribute("data-state", "open");
  });

  test("fills the viewport on mobile with the launcher hidden", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile only");
    await page.goto("/?mobile=fullscreen");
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

test.describe("unread badge and popups", () => {
  const popups = (page: Page) => page.locator("[data-widgo-popup]");
  const badge = (page: Page) => page.locator("[data-widgo-badge]");

  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.locator("#greet").click();
  });

  test("a proactive greeting shows a badge that clears when the chat opens", async ({ page }) => {
    await expect(badge(page)).toHaveText("1");
    await expect(root(page)).toHaveAttribute("data-unread", "1");
    await expect(launcher(page)).toHaveAttribute("aria-label", "Open chat, 1 unread");
    await page.locator("#greet").click();
    await expect(badge(page)).toHaveText("2");
    await openPanel(page);
    await expect(badge(page)).toHaveCount(0);
    await expect(root(page)).not.toHaveAttribute("data-unread", /.*/);
  });

  test("a popup previews the greeting as plain text and opens the chat", async ({ page }) => {
    await expect(popups(page)).toHaveCount(1);
    const preview = page.locator("[data-widgo-preview]");
    await expect(preview).toBeVisible();
    await expect(preview).toHaveText(/^Hi there! Looking for visiting hours\?/);
    await expect(preview).not.toContainText("**");
    await expect(popups(page)).toHaveAttribute("data-state", "open");
    await preview.click();
    await expect(panel(page)).toHaveAttribute("data-state", "open");
    await expect(popups(page)).toHaveCount(0);
    await expect(page.locator('[data-widgo-message][data-role="assistant"]')).toContainText(
      "Looking for visiting hours?",
    );
  });

  test("the × dismisses a popup but keeps the badge", async ({ page }) => {
    await expect(popups(page)).toHaveAttribute("data-state", "open");
    await page.locator("[data-widgo-dismiss]").click();
    await expect(popups(page)).toHaveCount(0);
    await expect(badge(page)).toHaveText("1");
    await expect(panel(page)).toHaveAttribute("data-state", "closed");
  });

  test("the popup sits above the launcher without covering it", async ({ page }) => {
    await expect(popups(page)).toHaveAttribute("data-state", "open");
    const btn = await launcher(page).boundingBox();
    if (!btn) throw new Error("no launcher box");
    // Polled: the popup rises into place, so it may still be settling.
    await expect
      .poll(async () => {
        const box = await popups(page).boundingBox();
        return box ? box.y + box.height : Number.POSITIVE_INFINITY;
      })
      .toBeLessThanOrEqual(btn.y);
    const pop = await popups(page).boundingBox();
    const viewport = page.viewportSize();
    if (!pop || !viewport) throw new Error("no boxes");
    expect(pop.x).toBeGreaterThanOrEqual(0);
    expect(pop.x + pop.width).toBeLessThanOrEqual(viewport.width);
  });
});

test.describe("popups at the start edge and in RTL", () => {
  for (const query of ["?position=start", "?dir=rtl"]) {
    test(`sit above the launcher on its side (${query})`, async ({ page }) => {
      await page.goto(`/${query}`);
      await page.locator("#greet").click();
      const popups = page.locator("[data-widgo-popup]");
      await expect(popups).toHaveAttribute("data-state", "open");
      const btn = await launcher(page).boundingBox();
      const viewport = page.viewportSize();
      if (!btn || !viewport) throw new Error("no boxes");
      await expect
        .poll(async () => {
          const box = await popups.boundingBox();
          return box ? box.y + box.height : Number.POSITIVE_INFINITY;
        })
        .toBeLessThanOrEqual(btn.y);
      const pop = await popups.boundingBox();
      if (!pop) throw new Error("no popup box");
      // Both hug the left edge.
      expect(btn.x).toBeLessThan(viewport.width / 2);
      expect(Math.abs(pop.x - btn.x)).toBeLessThanOrEqual(1);
    });
  }
});

test("Esc on a focused popup dismisses it and returns focus to the launcher", async ({ page }) => {
  await page.goto("/");
  await page.locator("#greet").click();
  const preview = page.locator("[data-widgo-preview]");
  await expect(page.locator("[data-widgo-popup]")).toHaveAttribute("data-state", "open");
  await preview.focus();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-widgo-popup]")).toHaveCount(0);
  await expect(launcher(page)).toBeFocused();
  await expect(page.locator("[data-widgo-badge]")).toHaveText("1");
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
    test.skip(isMobile, "the panel is a modal on mobile");
    await openPanel(page);
    await expect.poll(async () => (await panel(page).boundingBox())?.width).toBeCloseTo(380, 0);
  });
});
