import { describe, expect, it } from "vitest";
import { safeUrl } from "../../src/core/url";

describe("safeUrl", () => {
  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " java\tscript:alert(1)",
    "data:text/html,x",
    "vbscript:x",
    "/relative",
    "//x.y",
    "",
  ])("blocks %j", (href) => {
    expect(safeUrl(href)).toBeNull();
  });

  it.each(["tel:+977-1-4000000", "https://x.y", "http://x.y/a?b=1", "mailto:a@b.c"])(
    "allows %s",
    (href) => {
      expect(safeUrl(href)).toBe(href);
    },
  );
});
