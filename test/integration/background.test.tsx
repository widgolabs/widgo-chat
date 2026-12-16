import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createChat } from "../../src/core/chat";
import { ChatWidget } from "../../src/react/chat-widget";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

function root(background: React.ComponentProps<typeof ChatWidget>["background"]) {
  const chat = createChat({ adapter: controlled().adapter });
  render(<ChatWidget chat={chat} background={background} />);
  act(() => chat.open());
  return document.querySelector("[data-widgo-root]") as HTMLElement;
}

describe("custom panel background", () => {
  it("writes the light and dark tokens for a single colour", () => {
    const el = root("#e7f7ef");
    expect(el.style.getPropertyValue("--widgo-panel-bg-light")).toBe("#e7f7ef");
    expect(el.style.getPropertyValue("--widgo-panel-bg-dark")).toBe("#e7f7ef");
    expect(el.hasAttribute("data-panel-bg")).toBe(false);
  });

  it("takes a pair for the two themes", () => {
    const el = root({ light: "#e7f7ef", dark: "#102a20" });
    expect(el.style.getPropertyValue("--widgo-panel-bg-light")).toBe("#e7f7ef");
    expect(el.style.getPropertyValue("--widgo-panel-bg-dark")).toBe("#102a20");
  });

  it("flags a gradient so the theme rules pick the raw value", () => {
    const el = root({
      light: "linear-gradient(135deg, #ffd6e0, #fff1c7)",
      dark: "linear-gradient(135deg, #3b1d2a, #1f1a10)",
    });
    expect(el.getAttribute("data-panel-bg")).toBe("image");
    expect(el.style.getPropertyValue("--widgo-panel-bg-light")).toMatch(/^linear-gradient/);
  });

  it("keeps a host's own style and adds no stylesheet", () => {
    const el = root("#fff");
    expect(el.getAttribute("style")).toContain("--widgo-panel-bg-light");
    expect(el.getAttribute("style")).not.toContain("stylesheet");
    // A custom property value cannot terminate the declaration and start a new rule.
    expect(el.getAttribute("style")).not.toContain("}");
  });

  it("leaves the default look alone without the prop", () => {
    const el = root(undefined);
    expect(el.style.getPropertyValue("--widgo-panel-bg-light")).toBe("");
    expect(el.hasAttribute("data-panel-bg")).toBe(false);
  });
});
