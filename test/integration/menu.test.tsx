import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import type { Chat } from "../../src/core/types";
import { ChatWidget } from "../../src/react/chat-widget";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

const trigger = () => screen.getByRole("button", { name: "More options" });
const menu = () => document.querySelector("[data-widgo-menu]");
const items = () => screen.queryAllByRole("menuitem");

function setup(
  options: {
    menu?: { items?: { label: string; onSelect?: (chat: Chat) => void; href?: string }[] };
    initialMessages?: { id: string; content: string }[];
  } = {},
) {
  const chat = createChat({
    adapter: controlled().adapter,
    schedule: (flush) => flush(),
    initialMessages: options.initialMessages?.map((m) => ({
      id: m.id,
      role: "user" as const,
      content: m.content,
      status: "done" as const,
      createdAt: 0,
    })),
  });
  act(() => chat.open());
  const onSelect = vi.fn();
  const result = render(
    <ChatWidget
      chat={chat}
      menu={{
        items: options.menu?.items ?? [
          { label: "Visitor guide", href: "https://example.com/visit" },
          { label: "Clear chat", onSelect },
        ],
        newConversation: true,
      }}
    />,
  );
  return { chat, onSelect, result };
}

describe("Header menu", () => {
  it("is a menu button before Expand with the three ARIA attributes", () => {
    setup();
    const button = trigger();
    expect(button.hasAttribute("data-widgo-menu-trigger")).toBe(true);
    expect(button.getAttribute("aria-haspopup")).toBe("menu");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-controls")).toBeFalsy();
    const expand = screen.getByRole("button", { name: "Expand chat" });
    expect(button.compareDocumentPosition(expand)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(menu()?.getAttribute("role")).toBe("menu");
    expect(button.getAttribute("aria-controls")).toBe(menu()?.id);
  });

  it("focuses the first item on open and moves with arrows, Home and End", () => {
    setup();
    fireEvent.click(trigger());
    const all = items();
    expect(all).toHaveLength(3);
    expect(document.activeElement).toBe(all[0]);

    fireEvent.keyDown(all[0] as HTMLElement, { key: "ArrowDown" });
    expect(document.activeElement).toBe(all[1]);
    fireEvent.keyDown(all[1] as HTMLElement, { key: "End" });
    expect(document.activeElement).toBe(all[2]);
    fireEvent.keyDown(all[2] as HTMLElement, { key: "ArrowDown" });
    expect(document.activeElement).toBe(all[0]);
    fireEvent.keyDown(all[0] as HTMLElement, { key: "ArrowUp" });
    expect(document.activeElement).toBe(all[2]);
    fireEvent.keyDown(all[2] as HTMLElement, { key: "Home" });
    expect(document.activeElement).toBe(all[0]);
  });

  it("activates an item: onSelect receives the store, and the menu closes", () => {
    const { onSelect, chat } = setup();
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("menuitem", { name: "Clear chat" }));
    expect(onSelect).toHaveBeenCalledWith(chat);
    expect(menu()).toBeNull();
  });

  it("renders an allowlisted href as a link and drops an unsafe one", () => {
    const chat = createChat({ adapter: controlled().adapter });
    act(() => chat.open());
    render(
      <ChatWidget
        chat={chat}
        menu={{
          items: [
            { label: "Visitor guide", href: "https://example.com/visit" },
            { label: "Unsafe", href: "javascript:alert(1)" },
            { label: "Fallback", href: "javascript:alert(1)", onSelect: () => {} },
          ],
        }}
      />,
    );
    fireEvent.click(trigger());
    const link = screen.getByRole("menuitem", { name: "Visitor guide" });
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("href")).toBe("https://example.com/visit");
    expect(screen.queryByRole("menuitem", { name: "Unsafe" })).toBeNull();
    expect(screen.getByRole("menuitem", { name: "Fallback" }).tagName).toBe("BUTTON");
  });

  it("Escape closes the menu, returns focus to the trigger and leaves the panel open", () => {
    const { chat } = setup();
    const button = trigger();
    fireEvent.click(button);
    fireEvent.keyDown(items()[0] as HTMLElement, { key: "Escape" });
    expect(menu()).toBeNull();
    expect(chat.getState().open).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button);
  });

  it("Tab closes the menu, and a pointerdown outside closes it", () => {
    setup();
    fireEvent.click(trigger());
    fireEvent.keyDown(items()[0] as HTMLElement, { key: "Tab" });
    expect(menu()).toBeNull();

    fireEvent.click(trigger());
    fireEvent.pointerDown(document.body);
    expect(menu()).toBeNull();
  });

  it("Start new conversation resets the chat and focuses the composer", async () => {
    const { chat } = setup({ initialMessages: [{ id: "m", content: "earlier" }] });
    expect(chat.getState().messages).toHaveLength(1);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("menuitem", { name: "Start new conversation" }));
    expect(chat.getState().messages).toEqual([]);
    expect(chat.getState().status).toBe("idle");
    expect(menu()).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(document.querySelector("[data-widgo-input]")),
    );
  });

  it("uses a host-supplied newConversation string as the first item", () => {
    const chat = createChat({ adapter: controlled().adapter });
    act(() => chat.open());
    render(
      <ChatWidget
        chat={chat}
        menu={{ newConversation: "New chat", items: [{ label: "Later" }] }}
      />,
    );
    fireEvent.click(trigger());
    expect(items()[0]?.textContent).toBe("New chat");
  });
});
