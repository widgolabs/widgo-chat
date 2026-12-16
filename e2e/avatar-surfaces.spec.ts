import { expect, type Page, test } from "@playwright/test";

const launcher = (page: Page) => page.locator("[data-widgo-launcher]");
const root = (page: Page) => page.locator("[data-widgo-root]");

async function openPanel(page: Page) {
  await launcher(page).click();
  await expect(page.locator("[data-widgo-panel]")).toHaveAttribute("data-state", "open");
  // Let the panel's 300ms open transition finish before measuring anything inside it.
  await page.waitForTimeout(400);
}

test.describe("reply avatar placement", () => {
  test("sits beside the last reply of each run and leaves the header empty", async ({ page }) => {
    await page.goto("/?avatarAt=messages");
    await openPanel(page);

    await expect(page.locator("[data-widgo-header] [data-widgo-avatar]")).toHaveCount(0);
    const bubbles = page.locator('[data-widgo-message][data-role="assistant"]');
    const say = page.locator("[data-widgo-input]");
    await say.fill("hi");
    await say.press("Enter");
    await expect(bubbles.last()).toHaveAttribute("data-status", "done");

    const avatar = bubbles.last().locator("[data-widgo-message-avatar]");
    await expect(avatar).toHaveCount(1);
    await expect(avatar).toHaveAttribute("aria-hidden", "true");
    await expect(bubbles.last()).toHaveAttribute("data-widgo-avatar-group", "");
    // The face sits in the gutter, to the left of the bubble.
    const face = await avatar.boundingBox();
    const bubble = await bubbles.last().boundingBox();
    expect(face && bubble && face.x + face.width <= bubble.x + 1).toBe(true);
  });

  test("keeps the header face when it is not asked to move", async ({ page }) => {
    await page.goto("/?avatar=1");
    await openPanel(page);
    await expect(page.locator("[data-widgo-header] [data-widgo-avatar]")).toHaveCount(1);
    await expect(page.locator("[data-widgo-message-avatar]")).toHaveCount(0);
  });
});

test.describe("verdicts and stacked choices", () => {
  test("records a verdict and exposes the chosen animation", async ({ page }) => {
    await page.goto("/?fbAnim=burst");
    await openPanel(page);
    await expect(root(page)).toHaveAttribute("data-feedback-animation", "burst");

    const input = page.locator("[data-widgo-input]");
    await input.fill("hi");
    await input.press("Enter");
    const reply = page.locator('[data-widgo-message][data-role="assistant"]').last();
    await expect(reply).toHaveAttribute("data-status", "done");

    const helpful = reply.getByRole("button", { name: "Helpful", exact: true });
    await reply.hover();
    await helpful.click();
    await expect(helpful).toHaveAttribute("aria-pressed", "true");
    // No circle is painted by default; the accent fill and icon colour carry the state.
    const tint = await helpful.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(tint).toBe("rgba(0, 0, 0, 0)");
    const fill = await helpful.evaluate((el) => getComputedStyle(el.querySelector("svg")!).fill);
    expect(fill).not.toBe("none");
  });

  test("centres the label of a stacked suggestion", async ({ page }) => {
    await page.goto("/?sl=stack");
    await openPanel(page);
    const first = page.locator("[data-widgo-suggestion]").first();
    await expect(first).toBeVisible();
    expect(await first.evaluate((el) => getComputedStyle(el).textAlign)).toBe("center");
  });
});

test.describe("custom panel backgrounds", () => {
  test("paints a colour from both theme tokens", async ({ page }) => {
    await page.goto("/?bg=mint");
    await openPanel(page);
    const light = await root(page).evaluate((el) =>
      getComputedStyle(el).getPropertyValue("--widgo-panel-bg-light").trim(),
    );
    expect(light).toBe("#e7f7ef");
    await expect(root(page)).not.toHaveAttribute("data-panel-bg", "image");
  });

  test("flags a gradient so the theme picks the raw value", async ({ page }) => {
    await page.goto("/?bg=sunset-gradient");
    await openPanel(page);
    await expect(root(page)).toHaveAttribute("data-panel-bg", "image");
    const image = await page
      .locator("[data-widgo-panel]")
      .evaluate((el) => getComputedStyle(el).backgroundImage);
    expect(image).toContain("linear-gradient");
  });
});

test.describe("composer tools", () => {
  test("keeps the photo button in the tools row", async ({ page }) => {
    await page.goto("/?tools=1");
    await openPanel(page);
    const tools = page.locator("[data-widgo-tools]");
    await expect(tools).toBeVisible();
    const attach = page.locator("[data-widgo-tools] [data-widgo-attach]");
    await expect(attach).toHaveCount(1);
    const size = await attach.boundingBox();
    expect(size?.width).toBeGreaterThanOrEqual(32);
    expect(size?.height).toBeGreaterThanOrEqual(32);
    // No duplicate beside the field.
    await expect(page.locator("[data-widgo-composer] > [data-widgo-attach]")).toHaveCount(0);
  });
});

test.describe("avatar styles", () => {
  test("draws no avatar at all when the host gives none", async ({ page }) => {
    await page.goto("/");
    await openPanel(page);
    await expect(page.locator("[data-widgo-avatar]")).toHaveCount(0);
    await expect(page.locator("[data-widgo-message-avatar]")).toHaveCount(0);
  });

  test("renders an image spec with a cover fit", async ({ page }) => {
    await page.goto("/?av=img");
    await openPanel(page);
    const image = page.locator("[data-widgo-header] [data-widgo-avatar-image]");
    await expect(image).toHaveCount(1);
    await expect(image).toHaveAttribute("src", /avatar\.png$/);
    expect(await image.evaluate((el) => getComputedStyle(el).objectFit)).toBe("cover");
  });

  test("renders initials on a solid or gradient fill at a readable contrast", async ({ page }) => {
    await page.goto("/?av=initials");
    await openPanel(page);
    const initials = page.locator("[data-widgo-header] [data-widgo-avatar-initials]");
    await expect(initials).toHaveText("WD");
    expect(await initials.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
      "rgb(91, 108, 255)",
    );
    expect(await initials.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(24, 24, 27)");
    await page.goto("/?av=gradient&theme=dark");
    await openPanel(page);
    const gradient = page.locator("[data-widgo-header] [data-widgo-avatar-initials]");
    expect(await gradient.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain(
      "linear-gradient",
    );
  });

  test("rounds the face when asked and keeps the circle otherwise", async ({ page }) => {
    await page.goto("/?av=initials");
    await openPanel(page);
    const circle = page.locator("[data-widgo-header] [data-widgo-avatar]");
    expect(await circle.evaluate((el) => getComputedStyle(el).borderRadius)).toBe("50%");
    await page.goto("/?av=initials&avShape=rounded");
    await openPanel(page);
    const rounded = page.locator("[data-widgo-header] [data-widgo-avatar]");
    expect(await rounded.evaluate((el) => getComputedStyle(el).borderRadius)).toBe("9px");
  });

  test("keeps a render function reacting to the chat status", async ({ page }) => {
    await page.goto("/?av=mascot");
    await openPanel(page);
    const face = page.locator("[data-widgo-header] [data-widgo-avatar]");
    await expect(face).toContainText("🙂");
    const input = page.locator("[data-widgo-input]");
    await input.fill("hi");
    await input.press("Enter");
    await expect(face).not.toContainText("🙂");
  });
});
