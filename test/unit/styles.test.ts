import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/styles.css", "utf8");
const code = css.replace(/\/\*[\s\S]*?\*\//g, "");

type Rule = { selector: string; body: string; at: string[] };

/** Leaf style rules with the at-rules they sit in; keyframe steps are skipped. */
function parse(src: string): Rule[] {
  const rules: Rule[] = [];
  const stack: string[] = [];
  let buf = "";
  for (const ch of src) {
    if (ch === "{") {
      stack.push(buf.trim());
      buf = "";
    } else if (ch === "}") {
      const head = stack.pop() ?? "";
      const at = stack.filter((s) => s.startsWith("@"));
      if (!head.startsWith("@") && !at.some((a) => a.startsWith("@keyframes"))) {
        rules.push({ selector: head, body: buf.trim(), at });
      }
      buf = "";
    } else {
      buf += ch;
    }
  }
  return rules;
}

const rules = parse(code);
const decl = (body: string, prop: string): string | undefined =>
  new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`).exec(body)?.[1]?.trim();
const find = (pred: (r: Rule) => boolean) => rules.filter(pred);
const has = (r: Rule, s: string) => r.selector.includes(s);
const styled = '[data-styled="true"]';
const ms = (t: string) => (t.endsWith("ms") ? Number.parseFloat(t) : Number.parseFloat(t) * 1000);

describe("styles.css", () => {
  it("is unlayered and never uses rem", () => {
    expect(code).not.toMatch(/@layer/);
    expect(code).not.toMatch(/\d(?:\.\d+)?rem\b/);
  });

  it("selects by attribute only: no class or id selectors", () => {
    for (const r of rules) expect(r.selector).not.toMatch(/(^|[\s,>+~(])[.#][a-z_-]/i);
  });

  it("defines every spec token on :where([data-widgo-root]) so any host rule overrides it", () => {
    const root = find((r) => r.selector === ":where([data-widgo-root])" && r.at.length === 0)
      .map((r) => r.body)
      .join(";");
    // Zero specificity: a host class on the root wins whatever the stylesheet order.
    for (const r of rules) {
      if (r.selector === ":where([data-widgo-root])") continue;
      expect(r.body, r.selector).not.toMatch(
        /--widgo-(accent|bg|fg|muted|border|radius|font|surface|shadow|launcher(?:-fg)?)\s*:/,
      );
    }
    const tokens = {
      accent: undefined,
      bg: undefined,
      fg: undefined,
      muted: undefined,
      border: undefined,
      radius: "20px",
      font: undefined,
      width: "380px",
      height: "min(640px, 100dvh - 32px)",
      offset: "20px",
      z: "2147483000",
      ease: "cubic-bezier(.32, .72, 0, 1)",
      "composer-max": "160px",
      surface: undefined,
      shadow: undefined,
      launcher: undefined,
      "launcher-fg": undefined,
    } as const;
    for (const [name, value] of Object.entries(tokens)) {
      const v = decl(root, `--widgo-${name}`);
      expect(v, `--widgo-${name}`).toBeTruthy();
      if (value) expect(v?.replace(/0\./g, ".").replace(/\s+/g, " ")).toBe(value);
    }
    expect(decl(root, "--widgo-font")).toMatch(/system-ui/);
    expect(decl(root, "color-scheme")).toBe("light dark");
    expect(decl(root, "--widgo-bg")).toMatch(/light-dark\(/);
  });

  it("lets data-theme force a theme", () => {
    for (const t of ["light", "dark"]) {
      const r = find((x) => has(x, `[data-theme="${t}"]`));
      expect(r.some((x) => decl(x.body, "color-scheme") === t)).toBe(true);
    }
  });

  it("handles reduced motion, print and forced colors", () => {
    expect(code).toContain("@media (prefers-reduced-motion: reduce)");
    expect(code).toContain("@media print");
    expect(code).toContain("@media (forced-colors: active)");
    const print = find((r) => r.at.includes("@media print"));
    expect(print.some((r) => has(r, "[data-widgo-root]") && /display:\s*none/.test(r.body))).toBe(
      true,
    );
    const reduced = find((r) => r.at.includes("@media (prefers-reduced-motion: reduce)"));
    for (const part of ["[data-widgo-typing]", "[data-widgo-label]", "[data-widgo-panel]"]) {
      expect(
        reduced.some((r) => has(r, part)),
        part,
      ).toBe(true);
    }
    const forced = find((r) => r.at.includes("@media (forced-colors: active)"));
    expect(forced.some((r) => /outline/.test(r.body))).toBe(true);
    expect(forced.some((r) => /border/.test(r.body))).toBe(true);
  });

  it("keeps visual rules under [data-styled=true]", () => {
    for (const part of ["launcher", "panel", "header", "composer", "send", "suggestion"]) {
      const r = find((x) => has(x, `${styled} [data-widgo-${part}]`));
      expect(r.length, part).toBeGreaterThan(0);
    }
    // Colour tokens and shadows are visual: outside the styled scope only layout and motion remain.
    const visual = /var\(--widgo-(accent|bg|fg|muted|border)|box-shadow/;
    for (const r of rules) {
      if (r.at.some((a) => a.includes("forced-colors"))) continue;
      if (r.selector.includes(styled)) continue;
      const body = r.body.replace(/--widgo-[\w-]+\s*:[^;]+/g, "");
      expect(body, r.selector).not.toMatch(visual);
    }
  });

  it("keeps a closed panel laid out but hidden and fades it before hiding", () => {
    const closed = find((r) => has(r, "[data-widgo-panel]:not([open])"));
    expect(closed.length).toBeGreaterThan(0);
    const body = closed.map((r) => r.body).join(";");
    const display = decl(body, "display");
    expect(display).toBeTruthy();
    expect(display).not.toBe("none");
    expect(decl(body, "visibility")).toBe("hidden");
    expect(decl(body, "pointer-events")).toBe("none");
    const state = find((r) => has(r, '[data-widgo-panel][data-state="closed"]'));
    expect(state.length).toBeGreaterThan(0);
  });

  it("gives the closing panel transitions that all end together", () => {
    const r = find((x) => has(x, '[data-widgo-panel][data-state="closed"]') && x.at.length === 0);
    const transition = decl(r.map((x) => x.body).join(";"), "transition");
    expect(transition).toBeTruthy();
    const ends = (transition ?? "").split(",").map((part) => {
      const times = part.match(/[\d.]+m?s\b/g) ?? [];
      return times.reduce((sum, t) => sum + ms(t), 0);
    });
    expect(ends.length).toBeGreaterThan(1);
    expect(new Set(ends).size).toBe(1);
    expect(transition).toMatch(/opacity/);
    expect(transition).toMatch(/visibility/);
  });

  it("neutralises the dialog's UA styles", () => {
    const panel = find((r) => r.selector === "[data-widgo-panel]" && r.at.length === 0)
      .map((r) => r.body)
      .join(";");
    expect(decl(panel, "position")).toBe("fixed");
    expect(decl(panel, "margin")).toBe("0");
    expect(decl(panel, "padding")).toBe("0");
    expect(decl(panel, "max-width")).toBe("none");
    expect(decl(panel, "max-height")).toBe("none");
    expect(decl(panel, "inset")).toBe("auto");
    expect(decl(panel, "border")).toBeTruthy();
    expect(rules.some((r) => has(r, "[data-widgo-panel]::backdrop"))).toBe(true);
  });

  it("grows the composer with CSS up to the token", () => {
    const body = find((r) => has(r, "[data-widgo-input]") && r.at.length === 0)
      .map((r) => r.body)
      .join(";");
    expect(decl(body, "field-sizing")).toBe("content");
    expect(decl(body, "max-height")).toBe("var(--widgo-composer-max)");
  });

  it("hides live regions visually without display:none", () => {
    const sr = find((r) => has(r, "[data-widgo-sr]"));
    const body = sr.map((r) => r.body).join(";");
    expect(decl(body, "position")).toBe("absolute");
    expect(decl(body, "width")).toBe("1px");
    expect(decl(body, "height")).toBe("1px");
    expect(decl(body, "clip-path")).toBe("inset(50%)");
    expect(decl(body, "overflow")).toBe("hidden");
    expect(body).not.toMatch(/display:\s*none/);
  });

  it("styles the inner parts and animates message entry", () => {
    for (const part of ["messages-content", "typing", "label", "error", "retry"]) {
      expect(
        rules.some((r) => has(r, `[data-widgo-${part}]`)),
        part,
      ).toBe(true);
    }
    const enter = find((r) => has(r, "[data-widgo-message]:not([data-mounted])"));
    expect(enter.some((r) => decl(r.body, "opacity") === "0")).toBe(true);
    expect(code).toMatch(/@keyframes widgo-dot/);
    expect(code).toMatch(/@keyframes widgo-shimmer/);
    expect(code).toMatch(/background-clip:\s*text/);
  });

  it("keys fullscreen page effects on an open root", () => {
    const lock = find((r) =>
      r.selector.startsWith('html:has([data-widgo-root][data-fullscreen][data-state="open"])'),
    );
    expect(lock.some((r) => decl(r.body, "overflow") === "hidden")).toBe(true);
    const launcher = find((r) =>
      has(r, '[data-widgo-root][data-fullscreen][data-state="open"] [data-widgo-launcher]'),
    );
    expect(launcher.some((r) => decl(r.body, "visibility") === "hidden")).toBe(true);
    const list = find((r) => has(r, "[data-widgo-messages]")).map((r) => r.body);
    expect(list.some((b) => decl(b, "overscroll-behavior") === "contain")).toBe(true);
    expect(code).toMatch(/env\(safe-area-inset-bottom\)/);
  });

  it("resets host CSS on its own elements with explicit values", () => {
    expect(code).not.toMatch(/all:\s*unset/);
    const reset = find((r) => has(r, ":is(") && has(r, "[data-widgo-send]") && has(r, styled));
    const body = reset.map((r) => r.body).join(";");
    for (const prop of [
      "margin",
      "padding",
      "font",
      "line-height",
      "color",
      "background",
      "border",
    ]) {
      expect(decl(body, prop), prop).toBeTruthy();
    }
    expect(rules.some((r) => /box-sizing:\s*border-box/.test(r.body))).toBe(true);
  });

  it("puts the streaming caret inside the last Markdown block, after plain text otherwise", () => {
    const streaming = '[data-widgo-message][data-status="streaming"]';
    const caret = find((r) => has(r, streaming) && has(r, "::after") && r.at.length === 0);
    expect(caret.length).toBeGreaterThan(0);
    const selectors = caret.flatMap((r) =>
      r.selector.split(/,(?![^(]*\))/).map((s) => s.replace(/\s+/g, " ").trim()),
    );
    // The plain-text caret must skip Markdown, whose block wrapper would push it onto its own line.
    const plain = selectors.filter((s) => !s.includes("[data-widgo-md] >"));
    expect(plain.length).toBeGreaterThan(0);
    for (const s of plain) expect(s).toContain(":not(:has([data-widgo-md]))");
    expect(selectors.some((s) => s.includes("[data-widgo-md] > :last-child"))).toBe(true);
    expect(selectors.some((s) => /li:last-child::after$/.test(s))).toBe(true);
    const reduced = find((r) => r.at.includes("@media (prefers-reduced-motion: reduce)"));
    expect(reduced.some((r) => has(r, "[data-widgo-md]") && has(r, "::after"))).toBe(true);
  });

  it("quiets the empty-input send button: muted icon, no pointer, no press", () => {
    const sel = "[data-widgo-input]:placeholder-shown";
    const quiet = find((r) => has(r, sel) && has(r, "[data-widgo-send]") && !has(r, ":active"));
    const body = quiet.map((r) => r.body).join(";");
    // The muted token keeps 4.5:1 on the field, so the inactive icon stays legible.
    expect(decl(body, "color")).toBe("var(--widgo-muted)");
    expect(decl(body, "cursor")).toBe("default");
    expect(decl(body, "opacity")).toBeUndefined();
    const press = find((r) => has(r, sel) && has(r, "[data-widgo-send]") && has(r, ":active"));
    expect(press.some((r) => decl(r.body, "transform") === "none")).toBe(true);
  });

  it("puts a 2px accent focus ring on :focus-visible", () => {
    const focus = find((r) => has(r, ":focus-visible") && has(r, styled));
    expect(focus.some((r) => /outline:\s*2px solid var\(--widgo-accent\)/.test(r.body))).toBe(true);
  });

  it("never removes a focus ring, and rings the composer input", () => {
    const none = /^(none|0)\b/;
    for (const r of rules) {
      const outline = decl(r.body, "outline");
      if (has(r, ":focus") || has(r, "[data-widgo-input]")) {
        expect(outline && none.test(outline), r.selector).toBeFalsy();
      }
    }
    // The composer is drawn as the field, so the ring goes around it while the input is focused.
    const input = find(
      (r) => has(r, "[data-widgo-input]") && has(r, ":focus-visible") && has(r, styled),
    );
    // A calm accent edge and halo, with a transparent outline that forced colors paints.
    expect(
      input.some(
        (r) =>
          has(r, "[data-widgo-composer]:has(") &&
          /outline:\s*2px solid transparent/.test(r.body) &&
          /box-shadow:[^;]*var\(--widgo-accent\)/.test(r.body),
      ),
    ).toBe(true);
    // The input keeps an outline of its own (transparent, so forced colors still paint it).
    expect(
      input.some((r) => !has(r, ":has(") && /outline:\s*2px solid transparent/.test(r.body)),
    ).toBe(true);
    const forced = find((r) => r.at.includes("@media (forced-colors: active)"));
    expect(
      forced.some((r) => has(r, "[data-widgo-input]:focus-visible") && /outline/.test(r.body)),
    ).toBe(true);
  });

  it("styles the badge and popups under the styled scope", () => {
    for (const part of ["badge", "popup", "preview", "dismiss"]) {
      expect(find((x) => has(x, `${styled} [data-widgo-${part}]`)).length, part).toBeGreaterThan(0);
    }
  });

  it("keeps the badge out of the launcher's layout and its digits a fixed width", () => {
    const badge = find((r) => r.selector === "[data-widgo-badge]" && r.at.length === 0)
      .map((r) => r.body)
      .join(";");
    expect(decl(badge, "position")).toBe("absolute");
    const styledBadge = find((r) => has(r, `${styled} [data-widgo-badge]`))
      .map((r) => r.body)
      .join(";");
    expect(decl(styledBadge, "font-variant-numeric")).toBe("tabular-nums");
  });

  it("stacks popups above the launcher, following position, and clamps previews to 2 lines", () => {
    const stack = find((r) => r.selector === "[data-widgo-popups]" && r.at.length === 0)
      .map((r) => r.body)
      .join(";");
    expect(decl(stack, "position")).toBe("fixed");
    expect(decl(stack, "bottom")).toMatch(/var\(--widgo-offset\)/);
    expect(decl(stack, "inset-inline-end")).toBe("var(--widgo-offset)");
    expect(
      find((r) => has(r, '[data-position="start"]') && has(r, "[data-widgo-popups]")).length,
    ).toBeGreaterThan(0);
    const preview = find((r) => has(r, "[data-widgo-preview]"))
      .map((r) => r.body)
      .join(";");
    expect(decl(preview, "-webkit-line-clamp")).toBe("2");
  });

  it("lets a popup leave faster than it arrived", () => {
    const longest = (selector: string) => {
      const body = find((r) => r.selector === selector && r.at.length === 0)
        .map((r) => r.body)
        .join(";");
      const times = (decl(body, "transition") ?? "").match(/[\d.]+m?s\b/g) ?? [];
      return Math.max(...times.map(ms));
    };
    const enter = longest('[data-widgo-popup][data-state="open"]');
    const exit = longest("[data-widgo-popup]");
    expect(exit).toBeGreaterThan(0);
    expect(enter).toBeGreaterThan(exit);
  });

  it("presses the launcher to 0.97 and blurs the closed panel slightly", () => {
    const press = find((r) => has(r, "[data-widgo-launcher]") && has(r, ":active"));
    expect(press.some((r) => decl(r.body, "transform") === "scale(0.97)")).toBe(true);
    const closed = find((r) => has(r, '[data-widgo-panel][data-state="closed"]'))
      .map((r) => r.body)
      .join(";");
    expect(decl(closed, "filter")).toMatch(/blur\(/);
  });

  it("stops badge, popup and icon motion under reduced motion, and borders them in forced colors", () => {
    const reduced = find((r) => r.at.includes("@media (prefers-reduced-motion: reduce)"));
    for (const part of [
      "[data-widgo-popup]",
      "[data-widgo-badge]",
      "[data-widgo-icon]",
      "[data-widgo-orb]",
    ]) {
      expect(
        reduced.some((r) => has(r, part)),
        part,
      ).toBe(true);
    }
    const forced = find((r) => r.at.includes("@media (forced-colors: active)"));
    expect(forced.some((r) => has(r, "[data-widgo-popup]") && /border/.test(r.body))).toBe(true);
  });

  it("uses logical inline spacing and mirrors the panel origin in RTL", () => {
    expect(code).not.toMatch(/(padding|margin)-(left|right)\s*:/);
    for (const r of rules) {
      for (const prop of ["padding", "margin"]) {
        const parts = (decl(r.body, prop) ?? "").split(/\s+/);
        // A four-value shorthand with different left and right is physical asymmetry.
        if (parts.length === 4 && !parts[1]?.startsWith("env(")) {
          expect(parts[1], `${r.selector} ${prop}`).toBe(parts[3]);
        }
      }
    }
    const panel = find((r) => r.selector === "[data-widgo-panel]" && r.at.length === 0);
    expect(decl(panel.map((r) => r.body).join(";"), "transform-origin")).toMatch(/var\(/);
    const rtl = find((r) => has(r, ":dir(rtl)"));
    expect(rtl.some((r) => /--widgo-origin-x/.test(r.body))).toBe(true);
  });

  it("draws a morphing, turning, breathing orb and hides the dots behind it when styled", () => {
    for (const k of ["widgo-morph", "widgo-turn", "widgo-breathe"]) {
      expect(code, k).toMatch(new RegExp(`@keyframes ${k}\\b`));
    }
    const orb = find((r) => has(r, `${styled} [data-widgo-orb]`))
      .map((r) => r.body)
      .join(";");
    expect(decl(orb, "width")).toBe("14px");
    expect(decl(orb, "background")).toMatch(/radial-gradient/);
    expect(decl(orb, "animation")).toMatch(/widgo-morph/);
    const dots = find((r) => has(r, `${styled} [data-widgo-thinking] [data-widgo-typing]`));
    expect(dots.some((r) => decl(r.body, "display") === "none")).toBe(true);
  });

  it("ticks labels through one clipped cell, the old one leaving faster than the new arrives", () => {
    const ticker = find((r) => r.selector === "[data-widgo-ticker]")
      .map((r) => r.body)
      .join(";");
    expect(decl(ticker, "overflow")).toBe("hidden");
    const enter = find((r) => r.selector === "[data-widgo-ticker] > [data-widgo-label]")
      .map((r) => r.body)
      .join(";");
    const exit = find(
      (r) => r.selector === "[data-widgo-ticker] > [data-widgo-label][data-leaving]",
    )
      .map((r) => r.body)
      .join(";");
    expect(decl(enter, "animation")).toMatch(/widgo-tick-in/);
    expect(decl(exit, "animation")).toMatch(/widgo-tick-out/);
    const time = (a?: string) => ms(a?.match(/[\d.]+m?s\b/)?.[0] ?? "0");
    expect(time(decl(exit, "animation"))).toBeLessThan(time(decl(enter, "animation")));
    const reduced = find((r) => r.at.includes("@media (prefers-reduced-motion: reduce)"));
    expect(reduced.some((r) => has(r, "[data-widgo-label]") && /widgo-fade/.test(r.body))).toBe(
      true,
    );
  });

  it("fades the streaming caret softly rather than blinking it", () => {
    const caret = find((r) => has(r, '[data-status="streaming"]') && has(r, "::after"))
      .map((r) => r.body)
      .join(";");
    expect(decl(caret, "animation")).toMatch(/widgo-caret .*ease-in-out/);
    expect(decl(caret, "animation")).not.toMatch(/steps\(/);
    expect(decl(caret, "border-radius")).toBe("999px");
  });

  it("keeps the badge and launcher off the page colour", () => {
    const badge = find((r) => has(r, `${styled} [data-widgo-badge]`))
      .map((r) => r.body)
      .join(";");
    expect(badge).not.toMatch(/var\(--widgo-bg\)/);
    expect(decl(badge, "background")).toBe("var(--widgo-launcher-fg)");
    const launcher = find((r) => r.selector === `${styled} [data-widgo-launcher]`)
      .map((r) => r.body)
      .join(";");
    expect(decl(launcher, "background")).toBe("var(--widgo-launcher)");
  });
});
