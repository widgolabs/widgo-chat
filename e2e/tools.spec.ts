import { expect, type Page, test } from "@playwright/test";

const panel = (page: Page) => page.locator("[data-widgo-panel]");
const input = (page: Page) => page.locator("[data-widgo-input]");

async function openPanel(page: Page) {
  await page.locator("[data-widgo-launcher]").click();
  await expect(panel(page)).toHaveAttribute("data-state", "open");
}

test("inserts an emoji and picks a GIF from the example provider", async ({ page }) => {
  await page.goto("/?tools=1");
  await openPanel(page);

  const emojiTrigger = page.getByRole("button", { name: "Add emoji" });
  await emojiTrigger.click();
  const emojiDialog = page.getByRole("dialog", { name: "Add emoji" });
  await expect(emojiDialog).toBeVisible();
  await expect(page.getByRole("tab", { name: "Smileys" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "grinning", exact: true }).click();
  await expect(input(page)).toHaveValue("😀");

  await page.keyboard.press("Escape");
  await expect(emojiDialog).toHaveCount(0);
  await expect(emojiTrigger).toBeFocused();
  await expect(panel(page)).toHaveAttribute("data-state", "open");

  await page.getByRole("button", { name: "Add a GIF" }).click();
  const gifDialog = page.getByRole("dialog", { name: "Add a GIF" });
  await expect(gifDialog).toBeVisible();
  await expect(page.locator("[data-widgo-gif-skeleton]").first()).toBeVisible();
  const first = page.locator("[data-widgo-gif-item]").first();
  await expect(first).toBeVisible();
  await expect(first.locator("img")).toHaveAttribute("src", /\/gifs\/wave\.gif$/);
  await first.click();
  await expect(gifDialog).toHaveCount(0);

  const attachment = page.locator("[data-widgo-attachments] img").first();
  await expect(attachment).toHaveAttribute("src", /\/gifs\/wave\.gif$/);
  await expect(panel(page)).toHaveAttribute("data-state", "open");
});
