import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/tools.css", "utf8");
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

describe("tools.css", () => {
  it("is unlayered and never uses rem", () => {
    expect(code).not.toMatch(/@layer/);
    expect(code).not.toMatch(/\d(?:\.\d+)?rem\b/);
  });

  it("selects by attribute only: no class or id selectors", () => {
    for (const r of rules) expect(r.selector).not.toMatch(/(^|[\s,>+~(])[.#][a-z_-]/i);
  });

  it("keeps visual rules under [data-styled=true]", () => {
    for (const part of ["emoji-trigger", "voice", "gif-trigger", "emoji-popover", "gif-popover"]) {
      expect(
        find((r) => has(r, `${styled}`) && has(r, `[data-widgo-${part}]`)).length,
        part,
      ).toBeGreaterThan(0);
    }
    const visual = /var\(--widgo-(accent|bg|fg|muted|border)|box-shadow/;
    for (const r of rules) {
      if (r.at.some((a) => a.includes("forced-colors"))) continue;
      if (r.selector.includes(styled)) continue;
      const body = r.body.replace(/--widgo-[\w-]+\s*:[^;]+/g, "");
      expect(body, r.selector).not.toMatch(visual);
    }
  });

  it("anchors both pickers above the composer, inside the panel", () => {
    const composer = find((r) => r.selector === "[data-widgo-root] [data-widgo-composer]")
      .map((r) => r.body)
      .join(";");
    expect(decl(composer, "position")).toBe("relative");
    for (const part of ["emoji-popover", "gif-popover"]) {
      const body = find((r) => has(r, `[data-widgo-${part}]`) && r.at.length === 0)
        .map((r) => r.body)
        .join(";");
      expect(decl(body, "position"), part).toBe("absolute");
      expect(decl(body, "inset-inline"), part).toBe("0");
      expect(decl(body, "bottom"), part).toBe("calc(100% + 10px)");
      expect(decl(body, "overflow"), part).toBe("hidden");
      expect(decl(body, "max-height"), part).toBe("min(320px, 60vh)");
    }
  });

  it("draws the pickers as menu-like cards and frosts them on the frosted surface", () => {
    const card = find(
      (r) => has(r, `${styled}`) && has(r, "[data-widgo-emoji-popover]") && r.at.length === 0,
    )
      .map((r) => r.body)
      .join(";");
    expect(decl(card, "border-radius")).toBe("12px");
    expect(decl(card, "background")).toBe("var(--widgo-panel-bg)");
    expect(decl(card, "box-shadow")).toBe("var(--widgo-shadow)");

    const frosted = find((r) => has(r, '[data-surface="frosted"]'));
    const glass = frosted.find((r) =>
      /backdrop-filter:\s*blur\(30px\) saturate\(1\.8\)/.test(r.body),
    );
    expect(glass).toBeTruthy();
    expect(glass?.body).toMatch(/-webkit-backdrop-filter/);
    expect(glass?.body).toMatch(/color-mix\(in srgb, var\(--widgo-panel-bg\) 72%, transparent\)/);
    expect(glass?.selector).toContain(styled);
    for (const part of ["emoji-popover", "gif-popover"]) {
      expect(
        frosted.some((r) => has(r, `[data-widgo-${part}]`)),
        part,
      ).toBe(true);
    }
    const supports = find((r) => r.at.includes("@supports not (backdrop-filter: blur(1px))"));
    expect(supports.some((r) => /background:\s*var\(--widgo-panel-bg\)/.test(r.body))).toBe(true);
  });

  it("lays the tools out as one quiet row and the emoji as a 7-column grid", () => {
    const row = find((r) => r.selector === "[data-widgo-tools]" && r.at.length === 0)
      .map((r) => r.body)
      .join(";");
    expect(decl(row, "display")).toBe("flex");
    expect(decl(row, "align-items")).toBe("center");
    const grid = find((r) => r.selector === "[data-widgo-emoji-grid]" && r.at.length === 0)
      .map((r) => r.body)
      .join(";");
    expect(decl(grid, "grid-template-columns")).toBe("repeat(7, 1fr)");
    expect(decl(grid, "overflow-y")).toBe("auto");
  });

  it("gives the GIF results a two-column mosaic with lazy-friendly tiles", () => {
    const grid = find((r) => r.selector === "[data-widgo-gif-grid]" && r.at.length === 0)
      .map((r) => r.body)
      .join(";");
    expect(decl(grid, "grid-template-columns")).toBe("1fr 1fr");
    expect(decl(grid, "grid-auto-rows")).toBe("72px");
    expect(decl(grid, "overflow-y")).toBe("auto");
    expect(
      find((r) => has(r, "[data-widgo-gif-item]:nth-child(3n)")).some(
        (r) => decl(r.body, "grid-row") === "span 2",
      ),
    ).toBe(true);
    const img = find((r) => r.selector === "[data-widgo-gif-item] img")
      .map((r) => r.body)
      .join(";");
    expect(decl(img, "width")).toBe("100%");
    expect(decl(img, "object-fit")).toBe("cover");
    const empty = find((r) => has(r, "[data-widgo-gif-empty]"))
      .map((r) => r.body)
      .join(";");
    expect(decl(empty, "text-align")).toBe("center");
    expect(decl(empty, "grid-column")).toBe("1 / -1");
  });

  it("pulses the voice ring in opacity and scale only", () => {
    expect(code).toMatch(/@keyframes widgo-tools-ring\b/);
    const frames = code.slice(code.indexOf("@keyframes widgo-tools-ring"));
    const body = frames.slice(frames.indexOf("{"), frames.indexOf("}\n}") + 1);
    expect(body).toMatch(/opacity/);
    expect(body).toMatch(/transform:\s*scale\(/);
    expect(body).not.toMatch(/(^|[;{\s])(width|height|top|left|right|bottom|margin|padding)\s*:/);
    const listening = find((r) => has(r, "[data-widgo-voice][data-listening]"))
      .map((r) => r.body)
      .join(";");
    expect(decl(listening, "color")).toBe("var(--widgo-accent)");
  });

  it("handles reduced motion, print and forced colors", () => {
    const reduced = find((r) => r.at.includes("@media (prefers-reduced-motion: reduce)"));
    expect(
      reduced.some((r) => has(r, "[data-widgo-emoji-popover]") && /widgo-tools-fade/.test(r.body)),
    ).toBe(true);
    expect(reduced.some((r) => has(r, "[data-widgo-gif-skeleton]") && /none/.test(r.body))).toBe(
      true,
    );
    expect(
      reduced.some(
        (r) =>
          has(r, "[data-widgo-voice]") &&
          /animation:\s*none/.test(r.body) &&
          /transform:\s*none/.test(r.body),
      ),
    ).toBe(true);

    const print = find((r) => r.at.includes("@media print"));
    expect(print.some((r) => has(r, "[data-widgo-tools]") && /display:\s*none/.test(r.body))).toBe(
      true,
    );

    const forced = find((r) => r.at.includes("@media (forced-colors: active)"));
    expect(forced.some((r) => /border:\s*1px solid CanvasText/.test(r.body))).toBe(true);
  });

  it("uses logical inline spacing and never a physical side", () => {
    expect(code).not.toMatch(/(padding|margin)-(left|right)\s*:/);
    for (const r of rules) {
      for (const prop of ["padding", "margin"]) {
        const parts = (decl(r.body, prop) ?? "").split(/\s+/);
        if (parts.length === 4) expect(parts[1], `${r.selector} ${prop}`).toBe(parts[3]);
      }
    }
  });

  it("opens the pickers from the bottom edge, where their trigger sits", () => {
    for (const part of ["emoji-popover", "gif-popover"]) {
      const body = find((r) => has(r, `[data-widgo-${part}]`) && r.at.length === 0)
        .map((r) => r.body)
        .join(";");
      expect(decl(body, "transform-origin"), part).toBe("50% 100%");
    }
  });

  it("reads the GIF label at 10px", () => {
    const label = find((r) => has(r, "[data-widgo-gif-trigger] > span"))
      .map((r) => r.body)
      .join(";");
    expect(decl(label, "padding")).toBe("1px 4px");
    expect(decl(label, "font-size")).toBe("10px");
    expect(decl(label, "font-weight")).toBe("700");
  });

  it("keeps the picker's search field concentric with the popover", () => {
    const search = find((r) => has(r, `${styled}`) && has(r, "[data-widgo-emoji-search]"))
      .map((r) => r.body)
      .join(";");
    expect(decl(search, "border-radius")).toBe("4px");
  });

  it("presses the tool triggers like the composer's other buttons", () => {
    const press = find((r) => has(r, ":active") && has(r, styled));
    expect(press.length).toBeGreaterThan(0);
    expect(decl(press.map((r) => r.body).join(";"), "transform")).toBe("scale(0.97)");
    const selectors = press.map((r) => r.selector).join(" ");
    for (const part of ["emoji-trigger", "voice", "gif-trigger"]) {
      expect(selectors, part).toContain(`[data-widgo-${part}]`);
    }
  });

  it("dresses the photo button in the tools row like the tools", () => {
    const row = find(
      (r) => has(r, `${styled}`) && has(r, "[data-widgo-tools]") && has(r, "[data-widgo-attach]"),
    );
    expect(row.length).toBeGreaterThan(0);
    const body = row.map((r) => r.body).join(";");
    expect(decl(body, "width")).toBe("32px");
    expect(decl(body, "height")).toBe("32px");
    expect(decl(body, "border-radius")).toBe("50%");
    const hover = row.filter((r) => r.at.includes("@media (hover: hover) and (pointer: fine)"));
    expect(hover.some((r) => /var\(--widgo-fg\) 7%/.test(r.body))).toBe(true);
    const press = find(
      (r) =>
        has(r, ":active") &&
        has(r, "[data-widgo-tools]") &&
        has(r, "[data-widgo-attach]") &&
        decl(r.body, "transform") === "scale(0.97)",
    );
    expect(press.length).toBeGreaterThan(0);
  });

  it("waves 24 bars and stills the voice motion under reduced motion", () => {
    const wave = find((r) => has(r, "[data-widgo-wave] > span"));
    expect(wave.length).toBeGreaterThan(0);
    const body = wave.map((r) => r.body).join(";");
    expect(decl(body, "border-radius")).toBe("999px");
    expect(decl(body, "transform-origin")).toBeTruthy();
    const layer = find((r) => has(r, "[data-widgo-voice-layer]"));
    expect(layer.some((r) => decl(r.body, "position") === "absolute")).toBe(true);
    const aura = find((r) => has(r, '[data-variant="aura"][data-listening]'));
    expect(aura.some((r) => /radial-gradient|conic-gradient|linear-gradient/.test(r.body))).toBe(
      true,
    );
    // The aura only breathes in opacity; it never rotates its own box out of the field.
    expect(code).toMatch(/@keyframes widgo-voice-aura/);
    const auraFrames = code.slice(code.indexOf("@keyframes widgo-voice-aura"));
    const auraBody = auraFrames.slice(auraFrames.indexOf("{"), auraFrames.indexOf("}\n}") + 1);
    expect(auraBody).toMatch(/opacity/);
    expect(auraBody).not.toMatch(/transform|rotate/);
    const reduced = find((r) => r.at.includes("@media (prefers-reduced-motion: reduce)"));
    expect(
      reduced.some(
        (r) =>
          /data-widgo-voice|data-widgo-wave/.test(r.selector) && /animation:\s*none/.test(r.body),
      ),
    ).toBe(true);
  });
});
