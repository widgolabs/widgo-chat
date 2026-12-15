import { expect, type Page, type TestInfo, test } from "@playwright/test";

const launcher = (page: Page) => page.locator("[data-widgo-launcher]");
const panel = (page: Page) => page.locator("[data-widgo-panel]");
const input = (page: Page) => page.locator("[data-widgo-input]");
const reply = (page: Page) => page.locator('[data-widgo-message][data-role="assistant"]').last();
const up = (page: Page) => reply(page).getByRole("button", { name: "Helpful", exact: true });
const down = (page: Page) => reply(page).getByRole("button", { name: "Not helpful", exact: true });

async function openAndAsk(page: Page, query: string) {
  await page.goto(query);
  await launcher(page).click();
  await expect(panel(page)).toHaveAttribute("data-state", "open");
  await input(page).fill("hi");
  await input(page).press("Enter");
  await expect(reply(page)).toHaveAttribute("data-status", "done");
  await up(page).hover();
}

async function capture(page: Page, testInfo: TestInfo, name: string) {
  const body = await page.screenshot({
    path: `screenshots/feedback/${name}-${testInfo.project.name}.png`,
  });
  await testInfo.attach(name, { body, contentType: "image/png" });
}

const background = (page: Page, name: "Helpful" | "Not helpful") =>
  reply(page)
    .getByRole("button", { name, exact: true })
    .evaluate((el) => getComputedStyle(el).backgroundColor);

test.describe("feedback states", () => {
  test("hovers, presses and focuses without painting a circle", async ({ page }, testInfo) => {
    await openAndAsk(page, "/?fb=1");
    await expect(up(page)).toBeVisible();
    // The pointer is on the message, so the controls are in their hover state.
    expect(await background(page, "Helpful")).toBe("rgba(0, 0, 0, 0)");
    await capture(page, testInfo, "feedback-hover");

    await up(page).click();
    await expect(up(page)).toHaveAttribute("aria-pressed", "true");
    expect(await background(page, "Helpful")).toBe("rgba(0, 0, 0, 0)");
    const fill = await up(page)
      .locator("path")
      .evaluate((el) => getComputedStyle(el.parentElement as Element).fill);
    expect(fill).not.toBe("none");
    await capture(page, testInfo, "feedback-pressed");

    // A keyboard press is what makes :focus-visible match, then focus the control.
    await page.keyboard.press("Tab");
    await up(page).focus();
    expect(await up(page).evaluate((el) => el.matches(":focus-visible"))).toBe(true);
    const outline = await up(page).evaluate((el) => getComputedStyle(el).outlineWidth);
    expect(outline).toBe("2px");
    await capture(page, testInfo, "feedback-focus");
  });

  test("paints the opt-in circle on hover and on the pressed verdict", async ({
    page,
    isMobile,
  }) => {
    await openAndAsk(page, "/?fb=1&fbBg=1");
    await expect(page.locator("[data-widgo-root][data-feedback-background]")).toHaveCount(1);
    if (!isMobile) expect(await background(page, "Helpful")).not.toBe("rgba(0, 0, 0, 0)");
    await up(page).click();
    expect(await background(page, "Helpful")).not.toBe("rgba(0, 0, 0, 0)");
    await down(page).click();
    await expect(down(page)).toHaveAttribute("aria-pressed", "true");
    await expect(up(page)).toHaveAttribute("aria-pressed", "false");
  });

  test("keeps both thumbs centered on the footer's line", async ({ page }) => {
    await openAndAsk(page, "/?fb=1&ts=1");
    const boxes = await Promise.all([up(page).boundingBox(), down(page).boundingBox()]);
    expect(boxes[0]?.y).toBe(boxes[1]?.y);
    expect(boxes[0]?.height).toBe(boxes[1]?.height);
    // Different glyphs, not one rotated copy.
    const paths = await Promise.all([
      up(page).locator("path").getAttribute("d"),
      down(page).locator("path").getAttribute("d"),
    ]);
    expect(paths[0]).toBeTruthy();
    expect(paths[1]).toBeTruthy();
    expect(paths[0]).not.toBe(paths[1]);
    const rotate = await down(page)
      .locator("svg")
      .evaluate((el) => getComputedStyle(el).rotate);
    expect(rotate === "none" || rotate === "0deg").toBe(true);
  });
});
