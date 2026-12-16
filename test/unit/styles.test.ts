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
  it("separates the header by spacing, not a divider (no borders)", () => {
    const header = find((r) => r.at.length === 0 && /\[data-widgo-header\]\s*$/.test(r.selector));
    expect(header.some((r) => /border/.test(r.body))).toBe(false);
    const flat = find((r) => has(r, '[data-widgo-action][data-variant="flat"]'));
    expect(flat.some((r) => /background/.test(r.body) && !/border:/.test(r.body))).toBe(true);
  });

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

  it("fades a suggestions group in, and only fades it under reduced motion", () => {
    const enter = find((r) => has(r, "[data-widgo-suggestions]") && /widgo-view-in/.test(r.body));
    expect(enter.length).toBeGreaterThan(0);
    const reduced = find((r) => r.at.includes("@media (prefers-reduced-motion: reduce)"));
    expect(
      reduced.some((r) => has(r, "[data-widgo-suggestions]") && /widgo-fade/.test(r.body)),
    ).toBe(true);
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
    const enter = find((r) => has(r, '[data-widgo-message][data-role="user"]:not([data-mounted])'));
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

  it("places the fullscreen and sheet panels against the visual viewport", () => {
    const full = find(
      (r) =>
        r.at.length === 0 &&
        /^\[data-widgo-root\]\[data-fullscreen\]\s+\[data-widgo-panel\]$/.test(r.selector),
    );
    expect(full).toHaveLength(1);
    expect(decl(full[0].body, "height")).toBe("var(--widgo-vv-height, 100dvh)");
    expect(decl(full[0].body, "inset")).toBe("var(--widgo-vv-top, 0px) 0 auto");
    expect(decl(full[0].body, "width")).toBe("100%");
  });

  it("keeps the composer font at 16px on touch so iOS does not zoom", () => {
    const coarse = find(
      (r) =>
        r.at.includes("@media (max-width: 639px), (pointer: coarse)") &&
        has(r, "[data-widgo-input]"),
    );
    expect(coarse.some((r) => decl(r.body, "font-size") === "16px")).toBe(true);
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

  it("quiets the empty-input send button: a muted disc, no pointer, no press", () => {
    const sel = "[data-widgo-input]:placeholder-shown";
    const quiet = find((r) => has(r, sel) && has(r, "[data-widgo-send]") && !has(r, ":active"));
    const body = quiet.map((r) => r.body).join(";");
    // A solid muted disc under a surface-coloured arrow: 5.4:1 either way in both themes, so it
    // reads as a real button that is switched off instead of a smudge on the field.
    expect(decl(body, "color")).toBe("var(--widgo-surface)");
    expect(decl(body, "background")).toBe("var(--widgo-muted)");
    expect(decl(body, "cursor")).toBe("default");
    expect(decl(body, "opacity")).toBeUndefined();
    // Empty to ready animates the two colours and nothing else.
    const transition = decl(body, "transition") ?? "";
    expect(transition.match(/[\d.]+m?s\b/g)).toEqual(["150ms", "150ms"]);
    expect(transition).toMatch(/background-color/);
    expect(transition).toMatch(/color/);
    expect(transition).not.toMatch(/transform/);
    expect(quiet.every((r) => r.selector.includes('[type="submit"]'))).toBe(true);
    const press = find((r) => has(r, sel) && has(r, "[data-widgo-send]") && has(r, ":active"));
    expect(press.some((r) => decl(r.body, "transform") === "none")).toBe(true);
  });

  it("tints only a pointer's hover on the send disc, and the empty disc never", () => {
    const hover = find((r) => r.at.includes("@media (hover: hover) and (pointer: fine)"));
    const send = hover.find((r) => has(r, "[data-widgo-send]:hover"));
    expect(send).toBeTruthy();
    expect(decl(send?.body ?? "", "background")).toBe(
      "color-mix(in srgb, var(--widgo-accent) 90%, var(--widgo-accent-fg))",
    );
    // The empty rule is more specific, so a hover never wakes the quiet disc.
    const empty = find((r) => has(r, "[data-widgo-input]:placeholder-shown") && has(r, ":hover"));
    expect(empty.length).toBe(0);
  });

  it("gives the icon dismiss and the attachment remove a 24px target", () => {
    const dismiss = find(
      (r) => has(r, `${styled} [data-widgo-notice-dismiss]`) && has(r, '[data-kind="icon"]'),
    )
      .map((r) => r.body)
      .join(";");
    expect(decl(dismiss, "width")).toBe("24px");
    expect(decl(dismiss, "height")).toBe("24px");
    expect(decl(dismiss, "border-radius")).toBe("50%");

    const chip = find((r) => r.selector === "[data-widgo-attachment-remove]" && r.at.length === 0)
      .map((r) => r.body)
      .join(";");
    expect(decl(chip, "width")).toBe("18px");
    const hit = find((r) => r.selector.includes("[data-widgo-attachment-remove]::before"))
      .map((r) => r.body)
      .join(";");
    expect(decl(hit, "inset")).toBe("-3px");
    expect(decl(hit, "border-radius")).toBe("50%");
  });

  it("extends the feedback hit area 2px past its 24px face", () => {
    const base = find((r) => r.selector === "[data-widgo-feedback-button]" && r.at.length === 0)
      .map((r) => r.body)
      .join(";");
    expect(decl(base, "position")).toBe("relative");
    const hit = find((r) => r.selector.includes("[data-widgo-feedback-button]::before"))
      .map((r) => r.body)
      .join(";");
    expect(decl(hit, "inset")).toBe("-2px");
    expect(decl(hit, "border-radius")).toBe("50%");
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
    // A 45% accent edge measures 3.22:1 light / 4.26:1 dark against the field; 16% did not.
    expect(
      input.some(
        (r) =>
          has(r, "[data-widgo-composer]:has(") &&
          /45%, var\(--widgo-border\)/.test(r.body) &&
          /12%, transparent/.test(r.body),
      ),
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
    // A toast settles at 400ms; 450 lagged behind its own 250ms fade.
    expect(enter).toBe(400);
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
    const dots = find(
      (r) =>
        has(r, styled) &&
        has(r, '[data-widgo-thinking]:not([data-thinking="dots"], [data-thinking="bubble"])'),
    );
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

  it("styles the notice, actions and attachment parts under the styled scope", () => {
    const parts = [
      "notice",
      "notice-dismiss",
      "actions",
      "action",
      "action-icon",
      "attach",
      "attachments-preview",
      "attachment-remove",
      "attachments",
    ];
    for (const part of parts) {
      expect(
        rules.some((r) => has(r, `[data-widgo-${part}]`)),
        part,
      ).toBe(true);
    }
    for (const part of ["notice", "notice-dismiss", "actions", "action", "attach"]) {
      expect(
        find((r) => has(r, `${styled}`) && has(r, `[data-widgo-${part}]`)).length,
        part,
      ).toBeGreaterThan(0);
    }
  });

  it("styles the caption notice, times, options, feedback, badge and upload states under the styled scope", () => {
    for (const part of [
      "title-badge",
      "time",
      "message-time",
      "options",
      "option",
      "feedback",
      "feedback-button",
      "thinking-text",
      "uploading",
      "upload-overlay",
      "spinner",
      "attachment-error",
    ]) {
      expect(
        find((r) => has(r, `${styled}`) && has(r, `[data-widgo-${part}]`)).length,
        part,
      ).toBeGreaterThan(0);
    }

    const caption = find((r) => has(r, '[data-widgo-notice][data-variant="caption"]'))
      .map((r) => r.body)
      .join(";");
    expect(caption).toBeTruthy();
    expect(decl(caption, "background")).toBe("none");
    expect(decl(caption, "text-align")).toBe("center");
    expect(decl(caption, "color")).toBe("var(--widgo-muted)");

    const bubbles = find(
      (r) =>
        has(r, styled) && has(r, '[data-layout="bubbles"]') && has(r, "[data-widgo-suggestion]"),
    )
      .map((r) => r.body)
      .join(";");
    expect(decl(bubbles, "color")).toBe("var(--widgo-accent)");
    expect(decl(bubbles, "box-shadow")).toMatch(/var\(--widgo-accent\)/);

    const badge = find((r) => has(r, `${styled} [data-widgo-title-badge]`))
      .map((r) => r.body)
      .join(";");
    expect(decl(badge, "text-transform")).toBe("uppercase");
    expect(decl(badge, "font-size")).toBe("10px");
    expect(decl(badge, "font-weight")).toBe("600");
    expect(decl(badge, "letter-spacing")).toBe("0.04em");
    expect(decl(badge, "background")).toBe("var(--widgo-surface)");
    expect(decl(badge, "color")).toBe("var(--widgo-muted)");
  });

  it("lays tiles out as a keyboard-scrollable card row with a hidden scrollbar", () => {
    const row = find((r) => r.selector.includes('[data-layout="tiles"]'))
      .map((r) => r.body)
      .join(";");
    expect(row).toMatch(/overflow-x:\s*auto/);
    expect(row).toMatch(/scroll-snap-type:\s*x mandatory/);
    expect(row).toMatch(/scrollbar-width:\s*none/);
    expect(rules.some((r) => r.selector.includes("::-webkit-scrollbar"))).toBe(true);
    const card = find(
      (r) => has(r, styled) && has(r, '[data-layout="tiles"]') && has(r, "[data-widgo-action]"),
    )
      .map((r) => r.body)
      .join(";");
    expect(decl(card, "width")).toBe("104px");
    expect(decl(card, "border-radius")).toBe("14px");
    expect(decl(card, "background")).toBe("var(--widgo-surface)");
    expect(decl(card, "flex-direction")).toBe("column");
  });

  it("keeps feedback always visible, with hover only on pointer devices", () => {
    const hover = find((r) => r.at.includes("@media (hover: hover) and (pointer: fine)"));
    expect(hover.some((r) => has(r, ":hover") && has(r, "[data-widgo-feedback-button]"))).toBe(
      true,
    );
    // Never hidden: the verdict controls stay findable on every device.
    const all = find((r) => has(r, "[data-widgo-feedback"));
    expect(all.some((r) => decl(r.body, "opacity") === "0")).toBe(false);

    const reduced = find((r) => r.at.includes("@media (prefers-reduced-motion: reduce)"));
    expect(reduced.some((r) => has(r, "[data-widgo-spinner]") && /widgo-pulse/.test(r.body))).toBe(
      true,
    );
    expect(
      reduced.some((r) => has(r, "[data-widgo-typing]") && /widgo-fade|none/.test(r.body)),
    ).toBe(true);
    const forced = find((r) => r.at.includes("@media (forced-colors: active)"));
    expect(forced.some((r) => has(r, "[data-widgo-option]") && /border/.test(r.body))).toBe(true);
    expect(
      forced.some((r) => has(r, "[data-widgo-feedback-button]") && /border/.test(r.body)),
    ).toBe(true);
  });

  it("adds the glow token and paints an aura behind the composer without intercepting pointers", () => {
    const root = find((r) => r.selector === ":where([data-widgo-root])")
      .map((r) => r.body)
      .join(";");
    expect(decl(root, "--widgo-glow")).toBe("light-dark(#7aa7ff, #4f7cff)");

    const glow = find((r) => has(r, '[data-surface="glow"]'));
    expect(
      glow.some(
        (r) =>
          has(r, "[data-widgo-composer]") &&
          has(r, "::before") &&
          /filter:\s*blur\(40px\)/.test(r.body) &&
          /pointer-events:\s*none/.test(r.body),
      ),
    ).toBe(true);
    expect(
      glow.some(
        (r) => has(r, "[data-widgo-panel]") && has(r, "::after") && /radial-gradient/.test(r.body),
      ),
    ).toBe(true);
    expect(
      glow.some((r) => has(r, "[data-widgo-panel]") && /pointer-events:\s*none/.test(r.body)),
    ).toBe(true);
    for (const r of glow) {
      if (r.at.some((a) => a.includes("forced-colors"))) continue;
      if (r.at.some((a) => a.includes("prefers-reduced-motion"))) continue;
      if (
        r.selector.includes("[data-widgo-panel]") ||
        r.selector.includes("[data-widgo-composer]")
      ) {
        expect(r.selector, r.selector).toContain(styled);
      }
    }

    const forced = find((r) => r.at.includes("@media (forced-colors: active)"));
    expect(
      forced.some((r) => has(r, '[data-surface="glow"]') && /display:\s*none/.test(r.body)),
    ).toBe(true);
  });

  it("frosts surfaces with a prefixed blur and falls back to opaque without support", () => {
    const frosted = find((r) => has(r, '[data-surface="frosted"]'));
    const glass = frosted.find((r) =>
      /backdrop-filter:\s*blur\(30px\) saturate\(1\.8\)/.test(r.body),
    );
    expect(glass).toBeTruthy();
    expect(glass?.body).toMatch(/-webkit-backdrop-filter/);
    expect(glass?.body).toMatch(/color-mix\(in srgb, var\(--widgo-panel-bg\) 72%, transparent\)/);
    for (const part of ["panel", "menu", "popup", "home-row"]) {
      expect(
        frosted.some((r) => has(r, `[data-widgo-${part}]`)),
        part,
      ).toBe(true);
    }
    expect(glass?.selector).toContain(styled);

    const supports = find((r) => r.at.includes("@supports not (backdrop-filter: blur(1px))"));
    expect(supports.length).toBeGreaterThan(0);
    expect(supports.some((r) => /background:\s*var\(--widgo-panel-bg\)/.test(r.body))).toBe(true);
  });

  it("docks a sheet panel to the bottom, with a handle, a dimmed backdrop and reduced-motion fade", () => {
    const sheet = find((r) => has(r, '[data-mobile="sheet"]'));
    const panel = sheet.filter(
      (r) =>
        has(r, "[data-widgo-panel]") &&
        !has(r, "::backdrop") &&
        !has(r, "data-state") &&
        r.at.length === 0,
    );
    const body = panel.map((r) => r.body).join(";");
    expect(decl(body, "--widgo-sheet-h")).toBe("min(85dvh, var(--widgo-vv-height, 100dvh) - 48px)");
    expect(decl(body, "height")).toBe("var(--widgo-sheet-h)");
    expect(decl(body, "top")).toBe(
      "calc(var(--widgo-vv-top, 0px) + var(--widgo-vv-height, 100dvh) - var(--widgo-sheet-h))",
    );
    expect(decl(body, "border-radius")).toBe("20px 20px 0 0");
    expect(decl(body, "transition")).toMatch(/300ms/);
    expect(decl(body, "transform-origin")).toBe("50% 100%");
    // The geometry is layout; the rounded top and the handle are visual and stay styled-only.
    const radius = sheet.filter(
      (r) => has(r, "[data-widgo-panel]") && decl(r.body, "border-radius") === "20px 20px 0 0",
    );
    expect(radius.length).toBeGreaterThan(0);
    for (const r of radius) expect(r.selector).toContain(styled);

    const closed = sheet
      .filter((r) => has(r, 'data-state="closed"'))
      .map((r) => r.body)
      .join(";");
    expect(decl(closed, "transform")).toBe("translateY(100%)");

    const backdrop = sheet.filter((r) => has(r, "::backdrop"));
    expect(backdrop.some((r) => /rgb\(0 0 0 \/ 0?\.4\)/.test(r.body))).toBe(true);

    const handle = find((r) => has(r, "[data-widgo-sheet-handle]"));
    expect(handle.length).toBeGreaterThan(0);
    const handleBody = handle.map((r) => r.body).join(";");
    expect(decl(handleBody, "width")).toBe("36px");
    expect(decl(handleBody, "height")).toBe("4px");

    const reduced = find((r) => r.at.includes("@media (prefers-reduced-motion: reduce)"));
    expect(
      reduced.some((r) => has(r, '[data-mobile="sheet"]') && /opacity:\s*0/.test(r.body)),
    ).toBe(true);
    expect(reduced.some((r) => has(r, "[data-widgo-view]") && /widgo-fade/.test(r.body))).toBe(
      true,
    );
    expect(reduced.some((r) => has(r, "[data-widgo-menu]") && /widgo-fade/.test(r.body))).toBe(
      true,
    );
  });

  it("styles the menu as a small popover card and the home rows as full-width controls", () => {
    const card = find((r) => has(r, `${styled} [data-widgo-menu]`))
      .map((r) => r.body)
      .join(";");
    expect(decl(card, "padding")).toBe("4px");
    expect(decl(card, "border-radius")).toBe("12px");
    expect(decl(card, "background")).toBe("var(--widgo-panel-bg)");
    expect(decl(card, "box-shadow")).toBe("var(--widgo-shadow)");
    expect(decl(card, "animation")).toMatch(/widgo-menu-in 150ms ease-out/);

    const rowBase = find((r) => r.selector === "[data-widgo-menuitem]")
      .map((r) => r.body)
      .join(";");
    expect(decl(rowBase, "height")).toBe("32px");
    const row = find((r) => has(r, `${styled} [data-widgo-menuitem]`))
      .map((r) => r.body)
      .join(";");
    expect(decl(row, "border-radius")).toBe("8px");

    const reduced = find((r) => r.at.includes("@media (prefers-reduced-motion: reduce)"));
    expect(reduced.some((r) => has(r, "[data-widgo-menu]") && /widgo-fade/.test(r.body))).toBe(
      true,
    );

    const home = find((r) => has(r, `${styled} [data-widgo-home-title]`))
      .map((r) => r.body)
      .join(";");
    expect(decl(home, "font-size")).toBe("24px");
    expect(decl(home, "font-weight")).toBe("600");

    const start = find((r) => has(r, `${styled} [data-widgo-home-row]`))
      .map((r) => r.body)
      .join(";");
    expect(decl(start, "width")).toBe("100%");
    // Filled, not outlined: the row is a surface drawn as a flat control.
    expect(decl(start, "border")).toBeUndefined();
    expect(start).toMatch(/background: ?var\(--widgo-surface\)/);
  });

  it("draws each notice variant and action variant with structure, not colour, as the axis", () => {
    for (const variant of ["banner", "card"]) {
      expect(
        find(
          (r) => has(r, `${styled} [data-widgo-notice]`) && has(r, `[data-variant="${variant}"]`),
        ).length,
        variant,
      ).toBeGreaterThan(0);
    }
    for (const variant of ["solid", "outline"]) {
      expect(
        find(
          (r) => has(r, `${styled} [data-widgo-action]`) && has(r, `[data-variant="${variant}"]`),
        ).length,
        variant,
      ).toBeGreaterThan(0);
    }
    expect(find((r) => has(r, '[data-widgo-action][data-variant="ghost"]')).length).toBeGreaterThan(
      0,
    );
    const card = find((r) => has(r, '[data-widgo-notice][data-variant="card"]'))
      .map((r) => r.body)
      .join(";");
    expect(decl(card, "border-radius")).toBeTruthy();
    expect(decl(card, "border")).toBeTruthy();
  });

  it("sets tabular numerals on the clocks and counts so they never shimmy", () => {
    for (const part of ["time", "message-time", "conversation-time", "home-count"]) {
      const body = find((r) => has(r, styled) && has(r, `[data-widgo-${part}]`))
        .map((r) => r.body)
        .join(";");
      expect(decl(body, "font-variant-numeric"), part).toBe("tabular-nums");
    }
  });

  it("styles a non-image attachment as a clampable chip, and its name as a thumbnail", () => {
    const chip = find((r) => has(r, styled) && has(r, "[data-widgo-attachment-chip]"))
      .map((r) => r.body)
      .join(";");
    expect(decl(chip, "padding")).toBe("6px 10px");
    expect(decl(chip, "border-radius")).toBe("10px");
    expect(decl(chip, "font-size")).toBe("12px");
    expect(decl(chip, "line-height")).toBe("16px");
    expect(decl(chip, "-webkit-line-clamp")).toBe("3");
    expect(decl(chip, "overflow-wrap")).toBe("anywhere");
    expect(decl(chip, "background")).toMatch(/currentColor/);

    const name = find(
      (r) =>
        has(r, styled) &&
        has(r, "[data-widgo-attachments-preview]") &&
        has(r, "[data-widgo-attachment-name]"),
    )
      .map((r) => r.body)
      .join(";");
    expect(decl(name, "width")).toBe("44px");
    expect(decl(name, "height")).toBe("44px");
    expect(decl(name, "font-size")).toBe("10px");
    expect(decl(name, "line-height")).toBe("12px");
  });

  it("grows the send target on touch and carries the composer radius with it", () => {
    const coarse = find((r) => r.at.includes("@media (pointer: coarse)"));
    const send = coarse.find((r) => has(r, "[data-widgo-send]"));
    expect(decl(send?.body ?? "", "width")).toBe("40px");
    expect(decl(send?.body ?? "", "height")).toBe("40px");
    // 20px disc + 6px inset keeps the two curves concentric.
    const composer = coarse.find((r) => has(r, "[data-widgo-composer]"));
    expect(decl(composer?.body ?? "", "border-radius")).toBe("26px");
  });

  it("presses every remaining control to 0.97", () => {
    const pressed = find((r) => has(r, ":active") && r.at.length === 0);
    for (const part of [
      "[data-widgo-attach]",
      "[data-widgo-attachment-remove]",
      "[data-widgo-option]",
      "[data-widgo-feedback-button]",
    ]) {
      const sel = pressed.filter((r) => has(r, part));
      expect(sel.length, part).toBeGreaterThan(0);
      expect(
        sel.some((r) => decl(r.body, "transform") === "scale(0.97)"),
        part,
      ).toBe(true);
    }
    // The two that had no transition now carry the press.
    for (const part of ["[data-widgo-option]", "[data-widgo-feedback-button]"]) {
      const body = find((r) => has(r, `${styled} ${part}`) && r.at.length === 0)
        .map((r) => r.body)
        .join(";");
      expect(decl(body, "transition"), part).toMatch(/transform 160ms/);
    }
  });

  it("enters the launcher icons and badge from 0.9, not from nothing", () => {
    const open = find((r) => has(r, '[data-widgo-icon="open"]'));
    const close = find((r) => has(r, '[data-widgo-icon="close"]'));
    for (const r of [...open, ...close]) expect(decl(r.body, "transform")).toMatch(/scale\(0\.9\)/);
    const frames = code.slice(code.indexOf("@keyframes widgo-pop"));
    const body = frames.slice(frames.indexOf("{"), frames.indexOf("}\n}") + 1);
    expect(body).toMatch(/scale\(0\.9\)/);
  });

  it("lifts the launcher on a pointer's hover only", () => {
    const hover = find((r) => r.at.includes("@media (hover: hover) and (pointer: fine)"));
    const launcher = hover.find((r) => has(r, "[data-widgo-launcher]:hover"));
    expect(launcher).toBeTruthy();
    expect(decl(launcher?.body ?? "", "transform")).toBe("scale(1.04)");
    const elsewhere = find((r) => has(r, "[data-widgo-launcher]:hover")).filter(
      (r) => !r.at.includes("@media (hover: hover) and (pointer: fine)"),
    );
    expect(elsewhere.length).toBe(0);
  });

  it("balances the home heading and pretties reply paragraphs", () => {
    const title = find((r) => has(r, `${styled} [data-widgo-home-title]`))
      .map((r) => r.body)
      .join(";");
    expect(decl(title, "text-wrap")).toBe("balance");
    const paragraph = find((r) => has(r, `${styled} [data-widgo-md] p`))
      .map((r) => r.body)
      .join(";");
    expect(decl(paragraph, "text-wrap")).toBe("pretty");
  });

  it("keeps a pressed verdict pressed, and a pressed option on the accent text", () => {
    // A hover must never repaint a pressed verdict: the generic header-control hover list used to
    // outrank the pressed rule, so the fill vanished under the pointer that had just clicked it.
    const hover = find((r) => r.at.includes("@media (hover: hover) and (pointer: fine)"));
    const verdict = hover.filter((r) => has(r, "[data-widgo-feedback-button]"));
    expect(verdict.length).toBeGreaterThan(0);
    for (const r of verdict) {
      expect(r.selector).toContain(':not([aria-pressed="true"])');
    }
    const pressed = find(
      (r) =>
        has(r, '[data-widgo-feedback-button][aria-pressed="true"]') &&
        decl(r.body, "color") === "var(--widgo-accent)",
    );
    expect(pressed.length).toBeGreaterThan(0);

    // A chosen option is disabled once it is history; its text must stay on the accent fill.
    const disabled = find((r) => has(r, "[data-widgo-option]") && has(r, ":disabled"));
    expect(disabled.length).toBeGreaterThan(0);
    for (const r of disabled) {
      if (!decl(r.body, "color")) continue;
      expect(r.selector).toContain(':not([aria-pressed="true"])');
    }
    expect(
      find(
        (r) =>
          has(r, '[data-widgo-option][aria-pressed="true"]') &&
          decl(r.body, "color") === "var(--widgo-accent-fg)",
      ).length,
    ).toBeGreaterThan(0);
  });

  it("centres the label and icon of full-width stacked choices", () => {
    const stack = find(
      (r) =>
        has(r, styled) &&
        has(r, '[data-layout="stack"]') &&
        (has(r, "[data-widgo-suggestion]") || has(r, "[data-widgo-action]")),
    );
    expect(stack.length).toBeGreaterThan(0);
    const body = stack.map((r) => r.body).join(";");
    expect(decl(body, "text-align")).toBe("center");
    expect(decl(body, "justify-content")).toBe("center");
  });

  it("paints a soft, drifting glow that never intercepts a pointer", () => {
    const glow = find((r) => has(r, '[data-surface="glow"]'));
    const drift = glow.filter((r) => /animation: widgo-glow-drift/.test(r.body));
    expect(drift.length).toBeGreaterThan(0);
    const frames = code.slice(code.indexOf("@keyframes widgo-glow-drift"));
    const body = frames.slice(frames.indexOf("{"), frames.indexOf("}\n}") + 1);
    expect(body).toMatch(/translate|scale/);
    expect(body).not.toMatch(/(^|[;{\s])(width|height|margin|padding|top|left|right|bottom)\s*:/);
    expect(
      glow.some(
        (r) =>
          r.selector.includes("::before") &&
          r.selector.includes("::after") &&
          /pointer-events:\s*none/.test(r.body),
      ),
    ).toBe(true);
    const reduced = find((r) => r.at.includes("@media (prefers-reduced-motion: reduce)"));
    expect(
      reduced.some((r) => has(r, '[data-surface="glow"]') && /animation:\s*none/.test(r.body)),
    ).toBe(true);
  });

  it("frosts the header and composer over a stronger blur, with an edge highlight", () => {
    const frosted = find((r) => has(r, '[data-surface="frosted"]'));
    const glass = frosted.find((r) =>
      /backdrop-filter:\s*blur\(30px\) saturate\(1\.8\)/.test(r.body),
    );
    expect(glass).toBeTruthy();
    expect(
      frosted.some((r) => has(r, "[data-widgo-header]") && /backdrop-filter:\s*blur/.test(r.body)),
    ).toBe(true);
    expect(
      frosted.some(
        (r) => has(r, "[data-widgo-composer]") && /backdrop-filter:\s*blur/.test(r.body),
      ),
    ).toBe(true);
    expect(frosted.some((r) => /inset 0 0 0 1px color-mix/.test(r.body))).toBe(true);
  });

  it("resolves a custom panel background per theme, with a gradient fallback", () => {
    const root = find((r) => r.selector === ":where([data-widgo-root])")
      .map((r) => r.body)
      .join(";");
    const flat = (v?: string) =>
      v?.replace(/\s+/g, " ").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").trim();
    expect(flat(decl(root, "--widgo-panel-bg"))).toBe(
      "light-dark(var(--widgo-panel-bg-light, var(--widgo-bg)), var(--widgo-panel-bg-dark, var(--widgo-bg)))",
    );
    // light-dark() cannot hold an image, so a gradient picks the raw value per theme instead.
    const image = find((r) => has(r, '[data-panel-bg="image"]'));
    expect(
      image.some(
        (r) =>
          r.at.length === 0 &&
          !has(r, "[data-theme=") &&
          flat(decl(r.body, "--widgo-panel-bg")) === "var(--widgo-panel-bg-light, var(--widgo-bg))",
      ),
    ).toBe(true);
    expect(
      image.some(
        (r) =>
          has(r, '[data-theme="dark"]') &&
          flat(decl(r.body, "--widgo-panel-bg")) === "var(--widgo-panel-bg-dark, var(--widgo-bg))",
      ),
    ).toBe(true);
    expect(
      find(
        (r) =>
          r.at.includes("@media (prefers-color-scheme: dark)") &&
          has(r, '[data-panel-bg="image"]') &&
          has(r, ":not([data-theme])"),
      ).some(
        (r) =>
          flat(decl(r.body, "--widgo-panel-bg")) === "var(--widgo-panel-bg-dark, var(--widgo-bg))",
      ),
    ).toBe(true);

    const panel = find((r) => has(r, `${styled} [data-widgo-panel]`))
      .map((r) => r.body)
      .join(";");
    expect(decl(panel, "background")).toBe("var(--widgo-panel-bg)");
  });

  it("draws the reply avatar in the run's left gutter, mirrored in RTL", () => {
    const group = find((r) => has(r, "[data-widgo-message][data-widgo-avatar-group]"))
      .map((r) => r.body)
      .join(";");
    expect(decl(group, "margin-inline-start")).toBe("36px");
    const avatar = find((r) => r.selector === "[data-widgo-message-avatar]")
      .map((r) => r.body)
      .join(";");
    expect(decl(avatar, "width")).toBe("28px");
    expect(decl(avatar, "inset-inline-start")).toBe("-36px");
    expect(decl(avatar, "position")).toBe("absolute");
    expect(code).not.toMatch(/\[data-widgo-message-avatar\][^{]*\{[^}]*\bleft\s*:/);
    const styledAvatar = find((r) => r.selector === `${styled} [data-widgo-message-avatar]`)
      .map((r) => r.body)
      .join(";");
    expect(decl(styledAvatar, "border-radius")).toBe("50%");
  });

  it("keeps row suggestions on one line, sized to their text, and ellipsises an over-wide pill", () => {
    const pill = find((r) => has(r, `${styled} [data-widgo-suggestion]`))
      .map((r) => r.body)
      .join(";");
    expect(decl(pill, "white-space")).toBe("nowrap");
    expect(decl(pill, "flex")).toMatch(/^(none|0 0 auto)$/);
    expect(decl(pill, "max-width")).toBe("100%");
    expect(decl(pill, "overflow")).toBe("hidden");
    expect(decl(pill, "text-overflow")).toBe("ellipsis");
    // Tiles keep their own wrapped cards.
    const tiles = find((r) =>
      has(r, `${styled} [data-widgo-suggestions][data-layout="tiles"] [data-widgo-suggestion]`),
    )
      .map((r) => r.body)
      .join(";");
    expect(decl(tiles, "white-space")).toBe("normal");
  });

  it("never paints a feedback background unless the host opts in", () => {
    const pressed = find(
      (r) =>
        /\[data-widgo-feedback-button\]\[aria-pressed="true"\]$/.test(r.selector) &&
        !has(r, "[data-feedback-background]"),
    );
    expect(pressed.length).toBeGreaterThan(0);
    expect(pressed.every((r) => decl(r.body, "background") === undefined)).toBe(true);
    const optIn = find(
      (r) =>
        has(r, '[data-styled="true"][data-feedback-background]') &&
        has(r, '[data-widgo-feedback-button][aria-pressed="true"]'),
    );
    expect(optIn.length).toBeGreaterThan(0);
    const hover = find(
      (r) =>
        r.at.includes("@media (hover: hover) and (pointer: fine)") &&
        has(r, "[data-widgo-feedback-button]") &&
        has(r, ":hover"),
    );
    expect(
      hover.some(
        (r) =>
          /background/.test(r.body) && has(r, '[data-styled="true"][data-feedback-background]'),
      ),
    ).toBe(true);
    expect(
      hover.some((r) => /background/.test(r.body) && !has(r, "[data-feedback-background]")),
    ).toBe(false);
  });

  it("draws the down thumb as its own path and nudges both optically", () => {
    expect(code).not.toMatch(/\[data-widgo-feedback-button="down"\][^{]*>\s*svg\s*\{[^}]*rotate/);
    const up = find((r) => has(r, '[data-widgo-feedback-button="up"] > svg')).map((r) => r.body);
    const down = find((r) => has(r, '[data-widgo-feedback-button="down"] > svg')).map(
      (r) => r.body,
    );
    expect(up.join(";")).toMatch(/translate/);
    expect(down.join(";")).toMatch(/translate/);
    expect(up.join(";")).not.toBe(down.join(";"));
  });

  it("uses a real bubble, not a status line, for the bubble thinking style", () => {
    const bubble = find(
      (r) =>
        has(r, styled) &&
        has(r, '[data-thinking="bubble"]') &&
        has(r, '[data-role="assistant"]') &&
        has(r, 'data-status="pending"'),
    )
      .map((r) => r.body)
      .join(";");
    expect(decl(bubble, "background")).toBe("var(--widgo-surface)");
    expect(decl(bubble, "padding")).toBe("9px 14px");
    expect(decl(bubble, "border-radius")).toBe("18px");
  });

  it("gives avatar specs a covered image, initials text and a rounded shape", () => {
    const image = find((r) => has(r, `${styled} [data-widgo-avatar-image]`))
      .map((r) => r.body)
      .join(";");
    expect(decl(image, "object-fit")).toBe("cover");
    const initials = find((r) => has(r, `${styled} [data-widgo-avatar-initials]`))
      .map((r) => r.body)
      .join(";");
    expect(initials).toMatch(/display:\s*(grid|flex)/);
    expect(initials).toMatch(/font-weight:\s*600/);
    const header = find((r) =>
      r.selector.endsWith('[data-widgo-avatar][data-avatar-shape="rounded"]'),
    )
      .map((r) => r.body)
      .join(";");
    expect(decl(header, "border-radius")).toBe("9px");
    const reply = find((r) =>
      r.selector.endsWith('[data-widgo-message-avatar][data-avatar-shape="rounded"]'),
    )
      .map((r) => r.body)
      .join(";");
    expect(decl(reply, "border-radius")).toBe("8px");
  });
});
