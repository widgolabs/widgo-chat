import { afterEach, describe, expect, it } from "vitest";
import { gifSrc } from "../../src/gif/url";

const go = (url: string) =>
  (window as unknown as { happyDOM: { setURL(value: string): void } }).happyDOM.setURL(url);

afterEach(() => go("http://localhost:3000/"));

describe("gifSrc", () => {
  it("allows https images anywhere", () => {
    go("https://example.com/chat");
    expect(gifSrc("https://cdn.example.com/a.gif")).toBe("https://cdn.example.com/a.gif");
  });

  it("rejects http images from another origin", () => {
    go("https://example.com/chat");
    expect(gifSrc("http://cdn.example.com/a.gif")).toBeNull();
    expect(gifSrc("http://example.com/a.gif")).toBeNull();
  });

  it("resolves relative paths against a localhost page", () => {
    go("http://localhost:4173/?tools=1");
    expect(gifSrc("/gifs/a.gif")).toBe("http://localhost:4173/gifs/a.gif");
    expect(gifSrc("gifs/a.gif")).toBe("http://localhost:4173/gifs/a.gif");
    expect(gifSrc("http://localhost:4173/a.gif")).toBe("http://localhost:4173/a.gif");
  });

  it("rejects an absolute http URL on another host, even locally", () => {
    go("http://localhost:4173/?tools=1");
    expect(gifSrc("http://127.0.0.1:4173/a.gif")).toBeNull();
    expect(gifSrc("http://cdn.example/a.gif")).toBeNull();
  });

  it("resolves relative paths on an https page", () => {
    go("https://example.com/chat");
    expect(gifSrc("/gifs/a.gif")).toBe("https://example.com/gifs/a.gif");
  });

  it("rejects relative paths on a plain http production page", () => {
    go("http://example.com/chat");
    expect(gifSrc("/gifs/a.gif")).toBeNull();
  });

  it("rejects data, blob and script URLs", () => {
    go("http://localhost:4173/");
    expect(gifSrc("data:image/gif;base64,R0lGOD")).toBeNull();
    expect(gifSrc("blob:http://localhost:4173/abc")).toBeNull();
    expect(gifSrc("javascript:alert(1)")).toBeNull();
    expect(gifSrc("mailto:a@b.c")).toBeNull();
  });

  it("rejects a protocol-relative URL on another host", () => {
    go("http://localhost:4173/");
    expect(gifSrc("//evil.example/a.gif")).toBeNull();
  });
});
