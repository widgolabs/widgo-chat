import { describe, expect, it } from "vitest";
import { safeAvatarSrc, safeImageUrl, safeUrl } from "../../src/core/url";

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

  it.each([
    ["tel:+977-1-4000000", "tel:+977-1-4000000"],
    ["https://x.y", "https://x.y/"],
    ["HTTPS://X.Y/A", "https://x.y/A"],
    ["http://x.y/a?b=1", "http://x.y/a?b=1"],
    ["mailto:a@b.c", "mailto:a@b.c"],
    ["https://x.y/a b", "https://x.y/a%20b"],
  ])("allows %s as %s", (href, expected) => {
    expect(safeUrl(href)).toBe(expected);
  });

  it("returns the parsed form rather than the original spelling", () => {
    expect(safeUrl("https:\\evil.example")).toBe("https://evil.example/");
  });
});

describe("safeImageUrl", () => {
  it.each(["blob:http://localhost/1", "https://x.y/a.png", "http://x.y/a.png"])(
    "allows %s",
    (href) => {
      expect(safeImageUrl(href)).toBe(href);
    },
  );

  it.each([
    "javascript:alert(1)",
    "data:image/png;base64,x",
    "mailto:a@b.c",
    "tel:+15550100",
    "/relative",
    "",
  ])("blocks %j", (href) => {
    expect(safeImageUrl(href)).toBeNull();
  });
});

describe("safeAvatarSrc", () => {
  it.each([
    "https://x.y/a.png",
    "http://x.y/a.webp",
    "/avatar.svg",
    "./avatar.jpg",
    "avatar.svg",
    "blob:http://localhost/1",
    "data:image/png;base64,iVBORw0KGgo=",
    "data:image/jpeg;base64,/9j/4AAQ",
    "data:image/webp;base64,UklGRg==",
    "data:image/gif;base64,R0lGODlh",
    "data:image/png,not-base64",
    "DATA:IMAGE/PNG;BASE64,iVBORw0KGgo=",
  ])("allows %s", (src) => {
    expect(safeAvatarSrc(src)).toBe(src);
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " java\tscript:alert(1)",
    "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%3E",
    "DATA:IMAGE/SVG+XML;base64,PHN2Zz4=",
    "data:text/html,<img src=x>",
    "mailto:a@b.c",
    "tel:+15550100",
    "",
    "   ",
  ])("blocks %j", (src) => {
    expect(safeAvatarSrc(src)).toBeNull();
  });

  it.each([
    // Extra media-type tokens past the raster subtype would pass a prefix match.
    "data:image/png;svg+xml,<svg onload=alert(1)>",
    "data:image/jpeg;charset=utf-8,<svg>",
    "data:image/png;base64;charset=utf-8,x",
    "data:image/png;base64x,x",
    "data:image/pngx;base64,x",
  ])("rejects a data URI with extra tokens: %j", (src) => {
    expect(safeAvatarSrc(src)).toBeNull();
  });
});
