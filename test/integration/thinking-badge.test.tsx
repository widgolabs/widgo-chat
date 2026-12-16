import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createChat } from "../../src/core/chat";
import type { ChatWidgetProps } from "../../src/react/chat-widget";
import { ChatWidget } from "../../src/react/chat-widget";
import { Chat } from "../../src/react/namespace";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

const q = (sel: string) => document.querySelector(sel);

type WidgetExtras = Pick<ChatWidgetProps, "thinking" | "labels" | "badge" | "title">;

function widget(props: WidgetExtras = {}) {
  const ctl = controlled();
  const chat = createChat({ adapter: ctl.adapter, schedule: (f) => f() });
  const view = render(<ChatWidget chat={chat} {...props} />);
  act(() => chat.open());
  return { chat, ...ctl, ...view };
}

const status = () => q("[data-widgo-message] [data-widgo-thinking]");

describe("thinking styles", () => {
  it("defaults to the orb and marks the root", () => {
    widget();
    expect(q("[data-widgo-root]")?.getAttribute("data-thinking")).toBe("orb");
  });

  it("shows the orb while pending in the default style", () => {
    const { chat } = widget();
    act(() => chat.send("hi"));
    expect(status()?.querySelector("[data-widgo-orb]")).toBeTruthy();
    expect(status()?.querySelector("[data-widgo-typing]")).toBeTruthy();
  });

  it("shows dots with the thinking label in dots style", async () => {
    const { chat, emit, end } = widget({ thinking: "dots" });
    expect(q("[data-widgo-root]")?.getAttribute("data-thinking")).toBe("dots");
    act(() => chat.send("hi"));
    expect(status()?.querySelector("[data-widgo-typing]")).toBeTruthy();
    expect(status()?.querySelector("[data-widgo-thinking-text]")?.textContent).toBe("Thinking…");
    expect(status()?.querySelector("[data-widgo-orb]")).toBeNull();
    await act(async () => emit({ type: "status", label: "Searching" }));
    expect(status()?.querySelector("[data-widgo-thinking-text]")?.textContent).toBe("Searching");
    await act(async () => end());
    expect(status()).toBeNull();
  });

  it("uses an adapter label, or labels.thinking when there is none", () => {
    const { chat } = widget({ thinking: "dots", labels: { thinking: "Pensando…" } });
    act(() => chat.send("hi"));
    expect(status()?.textContent).toContain("Pensando…");
  });

  it("shimmers the text in shimmer style", () => {
    const { chat } = widget({ thinking: "shimmer" });
    act(() => chat.send("hi"));
    expect(q("[data-widgo-root]")?.getAttribute("data-thinking")).toBe("shimmer");
    expect(status()?.querySelector("[data-widgo-label]")?.textContent).toBe("Thinking…");
    expect(status()?.querySelector("[data-widgo-typing]")).toBeNull();
    expect(status()?.querySelector("[data-widgo-orb]")).toBeNull();
  });

  it("puts three dots in the reply's own bubble, then keeps that element for the text", async () => {
    const { chat, emit } = widget({ thinking: "bubble" });
    expect(q("[data-widgo-root]")?.getAttribute("data-thinking")).toBe("bubble");
    act(() => chat.send("hi"));
    const bubble = q('[data-widgo-message][data-role="assistant"]');
    expect(bubble?.hasAttribute("data-bubble")).toBe(true);
    expect(status()?.getAttribute("data-thinking")).toBe("bubble");
    expect(status()?.querySelectorAll("[data-widgo-typing] > i")).toHaveLength(3);
    expect(status()?.querySelector("[data-widgo-orb]")).toBeNull();
    expect(status()?.querySelector("[data-widgo-thinking-text]")).toBeNull();

    await act(async () => emit("Hi there"));
    // No swap: the same DOM node now carries the text and keeps the bubble.
    expect(q('[data-widgo-message][data-role="assistant"]')).toBe(bubble);
    expect(bubble?.hasAttribute("data-bubble")).toBe(true);
    expect(bubble?.textContent).toBe("Hi there");
    expect(status()).toBeNull();
  });
});

describe("title badge", () => {
  it("renders a pill right after the title", () => {
    widget({ badge: "Beta", title: "Support" });
    const badge = q("[data-widgo-title-badge]");
    expect(badge?.textContent).toBe("Beta");
    const title = q("[data-widgo-title]");
    expect(badge?.parentElement).toBe(title);
    expect(title?.firstChild?.textContent).toBe("Support");
    // The unread count keeps its own attribute.
    expect(q("[data-widgo-badge]")).toBeNull();
  });

  it("renders nothing without a badge", () => {
    widget();
    expect(q("[data-widgo-title-badge]")).toBeNull();
  });

  it("composes as a part with className", () => {
    const chat = createChat({ adapter: controlled().adapter });
    render(
      <Chat.Root chat={chat}>
        <Chat.Header>
          <Chat.Title>
            Support
            <Chat.TitleBadge className="mine">Beta</Chat.TitleBadge>
          </Chat.Title>
        </Chat.Header>
      </Chat.Root>,
    );
    const badge = q("[data-widgo-title-badge]");
    expect(badge?.classList.contains("mine")).toBe(true);
    expect(screen.getByText("Beta")).toBeTruthy();
  });
});
