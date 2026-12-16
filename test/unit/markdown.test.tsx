import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Markdown } from "../../src/markdown/index";

afterEach(cleanup);

function md(text: string): HTMLElement {
  const { container } = render(<Markdown text={text} />);
  const root = container.querySelector<HTMLElement>("[data-widgo-md]");
  expect(root).not.toBeNull();
  return root as HTMLElement;
}

describe("Markdown", () => {
  it("wraps the output in [data-widgo-md]", () => {
    expect(md("hi").hasAttribute("data-widgo-md")).toBe(true);
  });

  it("renders bold, em and inline code", () => {
    const root = md("**b** *e* `c`");
    expect(root.querySelector("strong")?.textContent).toBe("b");
    expect(root.querySelector("em")?.textContent).toBe("e");
    expect(root.querySelector("p code")?.textContent).toBe("c");
  });

  it("keeps a lone or unclosed single * literal", () => {
    const math = md("2 * 3 apples and 4 * 5 pears");
    expect(math.querySelector("em")).toBeNull();
    expect(math.textContent).toBe("2 * 3 apples and 4 * 5 pears");

    const open = md("an *unclosed tail");
    expect(open.querySelector("em")).toBeNull();
    expect(open.textContent).toBe("an *unclosed tail");

    const spaced = md("a * b *c* d");
    expect(spaced.querySelector("em")?.textContent).toBe("c");
    expect(spaced.textContent).toBe("a * b c d");
  });

  it("keeps empty bold and code markers literal", () => {
    for (const text of ["****", "a ``"]) {
      const root = md(text);
      expect(root.querySelector("strong, code"), text).toBeNull();
      expect(root.textContent).toBe(text);
    }
  });

  it("renders a fenced block as pre > code", () => {
    const root = md("```ts\nconst a = 1;\n```");
    const code = root.querySelector("pre > code");
    expect(code?.textContent).toBe("const a = 1;");
    expect(root.querySelectorAll("pre")).toHaveLength(1);
  });

  it("renders unordered and ordered lists", () => {
    const ul = md("- a\n- b");
    expect(ul.querySelectorAll("ul > li")).toHaveLength(2);
    expect(ul.querySelector("ul")?.textContent).toBe("ab");

    const ol = md("1. a\n2. b");
    expect(ol.querySelectorAll("ol > li")).toHaveLength(2);
    expect(ol.querySelector("ol > li")?.textContent).toBe("a");
  });

  it("linkifies safe URLs only", () => {
    const root = md("[x](https://a.b)");
    const a = root.querySelector("a");
    expect(a?.getAttribute("href")).toBe("https://a.b/");
    expect(a?.getAttribute("target")).toBe("_blank");
    expect(a?.getAttribute("rel")).toBe("noopener noreferrer");
    expect(a?.textContent).toBe("x");

    const unsafe = md("[x](javascript:alert(1))");
    expect(unsafe.querySelector("a")).toBeNull();
    expect(unsafe.textContent).toBe("x");
  });

  it("splits paragraphs on blank lines and keeps single newlines as <br>", () => {
    const root = md("one\n\ntwo");
    expect(root.querySelectorAll("p")).toHaveLength(2);
    expect(Array.from(root.querySelectorAll("p")).map((p) => p.textContent)).toEqual([
      "one",
      "two",
    ]);

    const br = md("a\nb");
    expect(br.querySelectorAll("p")).toHaveLength(1);
    expect(br.querySelectorAll("p br")).toHaveLength(1);
    expect(br.textContent).toBe("ab");
  });

  it("closes streaming tails: bold, code and fences", () => {
    const bold = md("**bold");
    expect(bold.querySelector("strong")?.textContent).toBe("bold");

    const code = md("`x");
    expect(code.querySelector("p code")?.textContent).toBe("x");

    const fence = md("```\nconst a = 1;");
    expect(fence.querySelector("pre > code")?.textContent).toBe("const a = 1;");
  });

  it("splits blocks on fences, list markers and blank lines", () => {
    const mixed = md("intro\n```\nx\n```\nafter");
    expect(Array.from(mixed.children).map((el) => el.tagName)).toEqual(["P", "PRE", "P"]);

    const lists = md("- a\n\n1. b");
    expect(Array.from(lists.children).map((el) => el.tagName)).toEqual(["UL", "OL"]);

    const paraThenList = md("a\n- b");
    expect(Array.from(paraThenList.children).map((el) => el.tagName)).toEqual(["P", "UL"]);

    expect(md("").children).toHaveLength(0);
  });

  it("renders raw HTML as literal text", () => {
    const root = md("<script>alert(1)</script>");
    expect(root.querySelector("script")).toBeNull();
    expect(root.textContent).toBe("<script>alert(1)</script>");
  });

  it("scans pathological link input in linear time", () => {
    for (const text of ["[a](".repeat(20000), "[".repeat(200000)]) {
      const start = performance.now();
      md(text);
      // Quadratic scanning takes tens of seconds here; the loose bound absorbs slow CI runners.
      expect(performance.now() - start).toBeLessThan(1000);
    }
  });

  it("keeps list and later block DOM nodes stable while a list grows", () => {
    const { container, rerender } = render(<Markdown text={"- a\n\npara"} />);
    const ul = container.querySelector("ul");
    const li = container.querySelector("li");
    const p = container.querySelector("p");
    rerender(<Markdown text={"- a\n- b\n\npara"} />);
    expect(container.querySelector("ul")).toBe(ul);
    expect(container.querySelector("li")).toBe(li);
    expect(container.querySelector("p")).toBe(p);
    expect(container.querySelectorAll("li")).toHaveLength(2);
  });
});
