import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import type { Chat } from "../../src/core/types";
import { Action, Actions } from "../../src/react/actions";
import { ChatWidget } from "../../src/react/chat-widget";
import { Root } from "../../src/react/root";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

const q = (sel: string) => document.querySelector(sel);
const follows = (a: Element | null, b: Element | null) =>
  Boolean(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

function widget(actions: ComponentProps<typeof ChatWidget>["actions"]) {
  const chat = createChat({ adapter: controlled().adapter });
  const view = render(<ChatWidget chat={chat} actions={actions} />);
  act(() => chat.open());
  return { chat, ...view };
}

describe("Actions", () => {
  it("renders a group with layout and placement attributes", () => {
    widget({ items: [{ label: "One" }], layout: "stack", placement: "bottom" });
    const group = q("[data-widgo-actions]");
    expect(group?.getAttribute("role")).toBe("group");
    expect(group?.getAttribute("data-layout")).toBe("stack");
    expect(group?.getAttribute("data-placement")).toBe("bottom");
  });

  it("defaults to a wrapping row above the composer, after the notice bottom", () => {
    widget({ items: [{ label: "One" }] });
    const group = q("[data-widgo-actions]");
    expect(group?.getAttribute("data-layout")).toBe("row");
    expect(follows(q("[data-widgo-messages]"), group as Element)).toBe(true);
    expect(follows(group as Element, q("[data-widgo-composer]"))).toBe(true);
  });

  it("places top actions above the message list", () => {
    widget({ items: [{ label: "One" }], placement: "top" });
    expect(follows(q("[data-widgo-actions]") as Element, q("[data-widgo-messages]"))).toBe(true);
  });

  it("renders allowlisted hrefs as links and keeps the group variant by default", () => {
    widget({
      items: [{ label: "Call", href: "tel:+15550100" }, { label: "Hours" }],
      variant: "solid",
    });
    const link = screen.getByRole("link", { name: "Call" });
    expect(link.getAttribute("href")).toBe("tel:+15550100");
    expect(link.getAttribute("data-variant")).toBe("solid");
    expect(screen.getByRole("button", { name: "Hours" }).getAttribute("data-variant")).toBe(
      "solid",
    );
  });

  it("drops an unsafe href and falls back to a button when onSelect exists", () => {
    const onSelect = vi.fn();
    widget({ items: [{ label: "Bad", href: "javascript:alert(1)", onSelect }] });
    const button = screen.getByRole("button", { name: "Bad" });
    expect(button.getAttribute("href")).toBeNull();
    expect(button.getAttribute("type")).toBe("button");
    fireEvent.click(button);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("omits an unsafe href with no onSelect", () => {
    widget({ items: [{ label: "Gone", href: "javascript:alert(1)" }] });
    expect(screen.queryByText("Gone")).toBeNull();
  });

  it("defaults to the borderless flat variant", () => {
    widget({ items: [{ label: "Hours" }] });
    expect(screen.getByRole("button", { name: "Hours" }).getAttribute("data-variant")).toBe("flat");
  });

  it("passes the chat to onSelect and supports per-item variant overrides", () => {
    const chat = { current: null as Chat | null };
    const onSelect = vi.fn((c: Chat) => {
      chat.current = c;
    });
    const { chat: store } = widget({
      items: [{ label: "Hours", onSelect, variant: "ghost" }],
      variant: "outline",
    });
    const button = screen.getByRole("button", { name: "Hours" });
    expect(button.getAttribute("data-variant")).toBe("ghost");
    fireEvent.click(button);
    expect(onSelect).toHaveBeenCalledWith(store);
    expect(chat.current).toBe(store);
  });

  it("wraps icons in hidden start or end slots", () => {
    widget({
      items: [
        { label: "Start", icon: <svg data-icon="s" /> },
        { label: "End", icon: <svg data-icon="e" />, iconPlacement: "end" },
        { label: "Plain" },
      ],
    });
    const start = screen.getByRole("button", { name: "Start" });
    expect(start.firstElementChild?.getAttribute("data-widgo-action-icon")).toBe("");
    expect(start.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
    const end = screen.getByRole("button", { name: "End" });
    expect(end.lastElementChild?.getAttribute("data-widgo-action-icon")).toBe("");
    expect(screen.getByRole("button", { name: "Plain" }).children).toHaveLength(0);
  });

  it("composes from parts with asChild and a custom element", () => {
    const chat = createChat({ adapter: controlled().adapter });
    const onSelect = vi.fn();
    render(
      <Root chat={chat}>
        <Actions layout="stack" placement="top">
          <Action onSelect={onSelect} asChild>
            <button type="button">Human help</button>
          </Action>
        </Actions>
      </Root>,
    );
    expect(q("[data-widgo-actions]")?.getAttribute("data-layout")).toBe("stack");
    fireEvent.click(screen.getByRole("button", { name: "Human help" }));
    expect(onSelect).toHaveBeenCalledWith(chat);
  });
});
