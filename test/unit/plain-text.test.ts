import { describe, expect, it } from "vitest";
import { plainText } from "../../src/core/plain-text";

describe("plainText", () => {
  it("strips emphasis, code and links, keeping their text", () => {
    expect(
      plainText("**City Hospital** is *open*, see `/visit` or [the guide](https://x.y)."),
    ).toBe("City Hospital is open, see /visit or the guide.");
  });

  it("drops list and heading markers and fences, folding lines into one", () => {
    expect(plainText("# Hours\n\n- Mon: 9\n- Tue: 10\n1. one\n```js\ncode()\n```")).toBe(
      "Hours Mon: 9 Tue: 10 one code()",
    );
  });

  it("keeps a quote marker, which the Markdown subset does not render as a quote", () => {
    expect(plainText("> not a quote")).toBe("> not a quote");
  });

  it("keeps a year that starts a line, which is not a list number", () => {
    expect(plainText("2024. A good year.")).toBe("2024. A good year.");
  });

  it("drops an unpaired trailing bold marker or backtick", () => {
    expect(plainText("Call **the desk")).toBe("Call the desk");
    expect(plainText("Run `npm i")).toBe("Run npm i");
  });

  it("keeps the label of a link whose URL contains parentheses", () => {
    expect(plainText("See [Foo](https://x.y/wiki/Foo_(bar)) now")).toBe("See Foo now");
  });

  it("keeps a lone asterisk and snake_case words literal", () => {
    expect(plainText("2 * 3 = 6 for file_name")).toBe("2 * 3 = 6 for file_name");
  });

  it("returns empty text for whitespace", () => {
    expect(plainText("  \n ")).toBe("");
  });
});
