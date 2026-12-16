// Captures every widget state from the example app for visual review. Not part of the package.
// Usage: start the example (`pnpm --filter example dev --port 4173`), then
//   node scripts/screenshots.mjs [out-dir] [base-url]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, devices } from "@playwright/test";

const out = process.argv[2] ?? "screenshots";
const base = process.argv[3] ?? "http://127.0.0.1:4173";
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const desktop = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 };
const mobile = { ...devices["iPhone 15"], defaultBrowserType: undefined };
delete mobile.defaultBrowserType;

const settle = (page, ms = 700) => page.waitForTimeout(ms);
const open = async (page) => {
  await page.locator("[data-widgo-launcher]").click();
  await page.locator('[data-widgo-panel][data-state="open"]').waitFor();
  await settle(page);
};
const send = async (page, text) => {
  await page.locator("[data-widgo-input]").fill(text);
  await page.locator("[data-widgo-input]").press("Enter");
};
const done = (page) =>
  page.locator('[data-widgo-root][data-status="idle"] [data-widgo-message][data-status="done"]');
const greet = async (page, n = 1) => {
  for (let i = 0; i < n; i++) {
    await page.locator("#greet").click();
    await settle(page, 300);
  }
  await settle(page);
};

const shots = [
  ["01-closed-badge-popups", desktop, "", async (p) => greet(p, 2)],
  ["02-open-empty", desktop, "", open],
  [
    "03-open-light",
    desktop,
    "",
    async (p) => {
      await open(p);
      await send(p, "What are the visiting hours?");
      await done(p).last().waitFor();
      await settle(p);
    },
  ],
  [
    "04-open-dark",
    desktop,
    "?theme=dark",
    async (p) => {
      await open(p);
      await send(p, "What are the visiting hours?");
      await done(p).last().waitFor();
      await settle(p);
    },
  ],
  [
    "05a-pending-orb",
    desktop,
    "?slow",
    async (p) => {
      await open(p);
      await send(p, "hi");
      await p.locator('[data-widgo-message][data-status="pending"] [data-widgo-orb]').waitFor();
      await settle(p, 1200);
    },
  ],
  [
    "05b-thinking",
    desktop,
    "?slow",
    async (p) => {
      await open(p);
      await send(p, "hi");
      await p.locator("[data-widgo-label]").waitFor({ timeout: 15000 });
      await settle(p, 1200);
    },
  ],
  [
    "05c-ticker",
    desktop,
    "?slow",
    async (p) => {
      await open(p);
      await send(p, "hi");
      await p.locator("[data-widgo-label][data-leaving]").waitFor({ timeout: 30000 });
      // Freeze the two labels mid-swap, so the still shows the tick.
      await p.evaluate(() => {
        for (const a of document.getAnimations()) {
          a.pause();
          if (a.animationName?.startsWith("widgo-tick")) a.currentTime = 120;
        }
      });
    },
  ],
  [
    "05d-thinking-dark",
    desktop,
    "?slow&theme=dark",
    async (p) => {
      await open(p);
      await send(p, "hi");
      await p.locator("[data-widgo-label]").waitFor({ timeout: 15000 });
      await settle(p, 1200);
    },
  ],
  [
    "05e-pending-orb-dark",
    desktop,
    "?slow&theme=dark",
    async (p) => {
      await open(p);
      await send(p, "hi");
      await p.locator('[data-widgo-message][data-status="pending"] [data-widgo-orb]').waitFor();
      await settle(p, 1200);
    },
  ],
  [
    "06-streaming",
    desktop,
    "?slow",
    async (p) => {
      await open(p);
      await send(p, "hi");
      await p.locator('[data-widgo-message][data-status="streaming"]').waitFor({ timeout: 40000 });
      await settle(p, 4000);
    },
  ],
  [
    "07-markdown",
    desktop,
    "",
    async (p) => {
      await open(p);
      await send(p, "md");
      await done(p).last().waitFor();
      await settle(p);
    },
  ],
  [
    "08-error-retry",
    desktop,
    "",
    async (p) => {
      await open(p);
      await send(p, "fail");
      await p.locator("[data-widgo-retry]").waitFor();
      await settle(p);
    },
  ],
  [
    "09-expanded",
    desktop,
    "",
    async (p) => {
      await open(p);
      await send(p, "md");
      await done(p).last().waitFor();
      await p.locator("[data-widgo-expand]").click();
      await settle(p);
    },
  ],
  [
    "10-mobile-open",
    mobile,
    "",
    async (p) => {
      await open(p);
      await send(p, "What are the visiting hours?");
      await done(p).last().waitFor();
      await p.locator("[data-widgo-input]").blur();
      await settle(p);
    },
  ],
  ["11-mobile-closed-popup", mobile, "", async (p) => greet(p, 1)],
  [
    "12-rtl-open",
    desktop,
    "?dir=rtl",
    async (p) => {
      await open(p);
      await send(p, "What are the visiting hours?");
      await done(p).last().waitFor();
      await settle(p);
    },
  ],
  [
    "12b-error-dark",
    desktop,
    "?theme=dark",
    async (p) => {
      await open(p);
      await send(p, "fail");
      await p.locator("[data-widgo-retry]").waitFor();
      await settle(p);
    },
  ],
  ["12c-open-empty-dark", desktop, "?theme=dark", open],
  [
    "12d-zoom-composer",
    desktop,
    "",
    async (p) => {
      await open(p);
      await p.locator("[data-widgo-input]").fill("When can I visit?");
      await settle(p, 300);
    },
  ],
  ["13-rtl-popups", desktop, "?dir=rtl", async (p) => greet(p, 2)],
  ["14-dark-popups", desktop, "?theme=dark", async (p) => greet(p, 2)],
  ["15-start-popups", desktop, "?position=start", async (p) => greet(p, 1)],
  [
    "16-dark-mobile-open",
    mobile,
    "?theme=dark",
    async (p) => {
      await open(p);
      await send(p, "md");
      await done(p).last().waitFor();
      await p.locator("[data-widgo-input]").blur();
      await settle(p);
    },
  ],
  [
    "17-feedback-hover",
    desktop,
    "?fb=1",
    async (p) => {
      await open(p);
      await send(p, "hi");
      await done(p).last().waitFor();
      await p.locator('[data-widgo-message][data-role="assistant"]').last().hover();
      await settle(p, 300);
    },
  ],
  [
    "18-feedback-pressed",
    desktop,
    "?fb=1",
    async (p) => {
      await open(p);
      await send(p, "hi");
      await done(p).last().waitFor();
      await p.locator('[data-widgo-message][data-role="assistant"]').last().hover();
      await p.getByRole("button", { name: "Helpful", exact: true }).click();
      await settle(p, 300);
    },
  ],
  [
    "19-feedback-focus",
    desktop,
    "?fb=1",
    async (p) => {
      await open(p);
      await send(p, "hi");
      await done(p).last().waitFor();
      await p.keyboard.press("Tab");
      await p.getByRole("button", { name: "Helpful", exact: true }).focus();
      await settle(p, 300);
    },
  ],
  [
    "20-feedback-background",
    desktop,
    "?fb=1&fbBg=1",
    async (p) => {
      await open(p);
      await send(p, "hi");
      await done(p).last().waitFor();
      await p.locator('[data-widgo-message][data-role="assistant"]').last().hover();
      await p.getByRole("button", { name: "Helpful", exact: true }).click();
      await settle(p, 300);
    },
  ],
  [
    "21-reply-typewriter",
    desktop,
    "?reply=typewriter&slow",
    async (p) => {
      await open(p);
      await send(p, "hi");
      await p.locator('[data-widgo-message][data-status="streaming"]').waitFor({ timeout: 40000 });
      await settle(p, 1200);
    },
  ],
  [
    "22-thinking-bubble",
    desktop,
    "?think=bubble&slow",
    async (p) => {
      await open(p);
      await send(p, "hi");
      await p.locator('[data-widgo-message][data-status="pending"]').waitFor();
      await settle(p, 800);
    },
  ],
  [
    "23-avatar-gradient-rounded",
    desktop,
    "?av=gradient&avShape=rounded",
    async (p) => {
      await open(p);
      await send(p, "hi");
      await done(p).last().waitFor();
      await settle(p);
    },
  ],
  ["24-avatar-mascot", desktop, "?av=mascot", open],
  [
    "25-suggestions-row",
    desktop,
    "",
    async (p) => {
      await open(p);
      await settle(p);
    },
  ],
];

const only = process.env.ONLY;
for (const [name, context, query, run] of shots) {
  if (only && !name.includes(only)) continue;
  const ctx = await browser.newContext({ ...context, colorScheme: "light" });
  const page = await ctx.newPage();
  await page.goto(`${base}/${query}`);
  await page.locator("[data-widgo-launcher]").waitFor();
  await run(page);
  const target = name.includes("zoom") ? page.locator("[data-widgo-panel]") : page;
  await target.screenshot({ path: join(out, `${name}.png`) });
  await ctx.close();
  console.log(name);
}
await browser.close();
