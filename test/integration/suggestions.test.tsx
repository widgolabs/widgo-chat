import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import type { ActionsOptions } from "../../src/react/actions";
import { ChatWidget } from "../../src/react/chat-widget";
import { Chat } from "../../src/react/namespace";
import type { SuggestionsOptions } from "../../src/react/suggestions";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

const q = (sel: string) => document.querySelector(sel);

type WidgetExtras = {
  suggestions?: string[] | SuggestionsOptions;
  actions?: ActionsOptions;
};

function widget(props: WidgetExtras) {
  const chat = createChat({ adapter: controlled().adapter });
  const view = render(<ChatWidget chat={chat} {...props} />);
  act(() => chat.open());
  return { chat, ...view };
}

describe("suggestion layouts", () => {
  it("keeps the plain array shape as a wrapping row", () => {
    widget({ suggestions: ["A", "B"] });
    expect(q("[data-widgo-suggestions]")?.hasAttribute("data-layout")).toBe(false);
    expect(document.querySelectorAll("[data-widgo-suggestion]")).toHaveLength(2);
  });

  it("takes an options object with a bubbles layout", () => {
    widget({ suggestions: { items: ["A", "B"], layout: "bubbles" } });
    const group = q("[data-widgo-suggestions]");
    expect(group?.getAttribute("role")).toBe("group");
    expect(group?.getAttribute("data-layout")).toBe("bubbles");
    expect(document.querySelectorAll("[data-widgo-suggestion]")).toHaveLength(2);
  });

  it("makes a tiles row keyboard scrollable", () => {
    widget({ suggestions: { items: ["A", "B"], layout: "tiles" } });
    const group = q("[data-widgo-suggestions]");
    expect(group?.getAttribute("data-layout")).toBe("tiles");
    expect(group?.getAttribute("tabindex")).toBe("0");
  });

  it("sends the suggestion text from either shape", () => {
    const { chat } = widget({ suggestions: { items: ["Ask", "Help"], layout: "bubbles" } });
    const send = vi.spyOn(chat, "send");
    fireEvent.click(screen.getByText("Help"));
    expect(send).toHaveBeenCalledWith("Help");
  });

  it("still only shows while the conversation is empty", () => {
    const { chat } = widget({ suggestions: { items: ["A"], layout: "tiles" } });
    act(() => chat.push({ role: "assistant", content: "hi" }));
    expect(q("[data-widgo-suggestions]")).toBeNull();
  });

  it("is available as a part with className", () => {
    const chat = createChat({ adapter: controlled().adapter });
    render(
      <Chat.Root chat={chat}>
        <Chat.Suggestions items={["A"]} layout="bubbles" className="mine" />
      </Chat.Root>,
    );
    const group = q("[data-widgo-suggestions]");
    expect(group?.getAttribute("data-layout")).toBe("bubbles");
    expect(group?.classList.contains("mine")).toBe(true);
  });
});

describe("action layouts", () => {
  it("accepts a bubbles layout", () => {
    widget({ actions: { items: [{ label: "One" }], layout: "bubbles" } });
    expect(q("[data-widgo-actions]")?.getAttribute("data-layout")).toBe("bubbles");
  });

  it("accepts a tiles layout, scrollable by keyboard, with icons wrapped", () => {
    widget({
      actions: {
        items: [{ label: "One", icon: <svg data-icon="" /> }],
        layout: "tiles",
      },
    });
    const group = q("[data-widgo-actions]");
    expect(group?.getAttribute("data-layout")).toBe("tiles");
    expect(group?.getAttribute("tabindex")).toBe("0");
    const action = screen.getByRole("button", { name: "One" });
    expect(action.getAttribute("data-widgo-action")).toBe("");
    expect(action.querySelector("[data-widgo-action-icon]")).toBeTruthy();
  });

  it("leaves row and stack groups out of the tab order themselves", () => {
    widget({ actions: { items: [{ label: "One" }], layout: "stack" } });
    expect(q("[data-widgo-actions]")?.hasAttribute("tabindex")).toBe(false);
  });
});
