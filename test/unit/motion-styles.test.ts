import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/motion.css", "utf8");
const code = css.replace(/\/\*[\s\S]*?\*\//g, "");

type Rule = { selector: string; body: string; at: string[] };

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

describe("motion.css", () => {
  it("is unlayered, uses px and selects by attributes only", () => {
    expect(code).not.toMatch(/@layer/);
    expect(code).not.toMatch(/\d(?:\.\d+)?rem\b/);
    for (const r of rules) expect(r.selector).not.toMatch(/(^|[\s,>+~(])[.#][a-z_-]/i);
  });

  it("declares a starting state for every reply style", () => {
    for (const style of ["grow", "fade", "blur", "typewriter", "slide", "none"]) {
      expect(
        find((r) => has(r, `[data-reply-animation="${style}"]`)).length,
        style,
      ).toBeGreaterThan(0);
    }
    const grow = find(
      (r) =>
        has(r, '[data-reply-animation="grow"]') &&
        has(r, "[data-widgo-message]") &&
        has(r, "[data-bubble]") &&
        has(r, ":not([data-reply-in])"),
    )
      .map((r) => r.body)
      .join(";");
    expect(decl(grow, "transform")).toBe("scale(0.6)");
    expect(decl(grow, "opacity")).toBe("0");
    const slide = find(
      (r) =>
        has(r, '[data-reply-animation="slide"]') &&
        has(r, "[data-bubble]") &&
        has(r, ":not([data-reply-in])"),
    )
      .map((r) => r.body)
      .join(";");
    expect(decl(slide, "transform")).toBe("translateY(8px)");
  });

  it("runs the entrances for the requested durations on a strong curve", () => {
    const base = find(
      (r) =>
        has(r, '[data-widgo-message][data-role="assistant"]') &&
        decl(r.body, "transition") !== undefined,
    )
      .map((r) => r.body)
      .join(";");
    expect(decl(base, "transition")).toMatch(/opacity 200ms/);
    expect(decl(base, "transition")).toMatch(
      /transform 250ms cubic-bezier\(0\.34, ?1\.4, ?0\.64, ?1\)/,
    );
    const fade = find(
      (r) => has(r, '[data-reply-animation="fade"]') && has(r, "[data-widgo-chunk]"),
    )
      .map((r) => r.body)
      .join(";");
    expect(decl(fade, "animation")).toMatch(/200ms/);
    const blur = find(
      (r) => has(r, '[data-reply-animation="blur"]') && has(r, "[data-widgo-chunk]"),
    )
      .map((r) => r.body)
      .join(";");
    expect(decl(blur, "animation")).toMatch(/300ms/);
    expect(code).toMatch(/@keyframes widgo-chunk-blur\b/);
  });

  it("can restart a Markdown reply's animation without remounting it", () => {
    for (const beat of ["0", "1"]) {
      expect(
        find(
          (r) =>
            has(r, "[data-widgo-reply-text]") &&
            has(r, `[data-beat="${beat}"]`) &&
            decl(r.body, "animation") !== undefined,
        ).length,
        beat,
      ).toBeGreaterThan(0);
    }
  });

  it("drops the chunk motion and keeps only a fade under reduced motion", () => {
    const reduced = find((r) => r.at.includes("@media (prefers-reduced-motion: reduce)"));
    expect(reduced.length).toBeGreaterThan(0);
    expect(
      reduced.some(
        (r) =>
          has(r, "[data-widgo-chunk]") &&
          (/animation:\s*none/.test(r.body) || /animation-duration:\s*0/.test(r.body)),
      ),
    ).toBe(true);
    expect(
      reduced.some((r) => has(r, "[data-widgo-message]") && /transition:\s*opacity/.test(r.body)),
    ).toBe(true);
  });

  it("never animates layout properties", () => {
    for (const r of rules) {
      if (decl(r.body, "animation") && !has(r, "[data-widgo-feedback-particle]")) {
        expect(r.body, r.selector).not.toMatch(
          /(^|[;{\s])(width|height|margin|padding|top|left|right|bottom)\s*:/,
        );
      }
    }
  });

  it("animates a pressed verdict with transform and opacity, and stills it under reduced motion", () => {
    for (const name of ["widgo-feedback-pop", "widgo-feedback-burst", "widgo-feedback-bounce"]) {
      expect(code, name).toMatch(new RegExp(`@keyframes ${name}\\b`));
      const frames = code.slice(code.indexOf(`@keyframes ${name}`));
      const body = frames.slice(frames.indexOf("{"), frames.indexOf("}\n}") + 1);
      expect(body).toMatch(/transform|scale|rotate|translate/);
      expect(body).not.toMatch(/(^|[;{\s])(width|height|margin|padding|top|left|right|bottom)\s*:/);
    }
    for (const anim of ["pop", "burst", "bounce"]) {
      // The root picks the keyframe name; the pressed icon just runs it.
      expect(
        find(
          (r) =>
            has(r, `[data-feedback-animation="${anim}"]`) &&
            decl(r.body, "--widgo-feedback-anim") === `widgo-feedback-${anim}`,
        ).length,
      ).toBeGreaterThan(0);
    }
    expect(
      find(
        (r) => has(r, "[data-widgo-feedback-play]") && /var\(--widgo-feedback-anim\)/.test(r.body),
      ).length,
    ).toBeGreaterThan(0);
    const reduced = find((r) => r.at.includes("@media (prefers-reduced-motion: reduce)"));
    expect(
      reduced.some(
        (r) =>
          has(r, "[data-widgo-feedback") &&
          (/animation:\s*none/.test(r.body) || /animation-duration:\s*0/.test(r.body)),
      ),
    ).toBe(true);
  });
});
