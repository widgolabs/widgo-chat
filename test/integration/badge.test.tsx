import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createChat } from "../../src/core/chat";
import { ChatWidget } from "../../src/react/chat-widget";
import { Chat } from "../../src/react/namespace";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

const q = (sel: string) => document.querySelector(sel);
const make = () => createChat({ adapter: controlled().adapter, schedule: (f) => f() });
const push = (chat: ReturnType<typeof make>, n = 1) =>
  act(() => {
    for (let i = 0; i < n; i++) chat.push({ role: "assistant", content: `m${i}` });
  });

describe("unread badge", () => {
  it("renders no badge and no data-unread while nothing is unread", () => {
    render(<ChatWidget chat={make()} />);
    expect(q("[data-widgo-badge]")).toBeNull();
    expect(q("[data-widgo-root]")?.hasAttribute("data-unread")).toBe(false);
    expect(screen.getByLabelText("Open chat")).toBeTruthy();
  });

  it("shows the count on the launcher, reflects it on the root and names it", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    push(chat, 2);
    const badge = q("[data-widgo-launcher] [data-widgo-badge]");
    expect(badge?.textContent).toBe("2");
    // The launcher's name carries the count, so the badge itself stays out of the tree.
    expect(badge?.getAttribute("aria-hidden")).toBe("true");
    expect(q("[data-widgo-root]")?.getAttribute("data-unread")).toBe("2");
    expect(q("[data-widgo-launcher]")?.getAttribute("aria-label")).toBe("Open chat, 2 unread");
  });

  it("caps the badge text at 9+ but keeps the exact count in the name", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    push(chat, 12);
    expect(q("[data-widgo-badge]")?.textContent).toBe("9+");
    expect(q("[data-widgo-root]")?.getAttribute("data-unread")).toBe("12");
    expect(q("[data-widgo-launcher]")?.getAttribute("aria-label")).toBe("Open chat, 12 unread");
  });

  it("clears when the chat opens", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    push(chat);
    fireEvent.click(q("[data-widgo-launcher]") as Element);
    expect(q("[data-widgo-badge]")).toBeNull();
    expect(q("[data-widgo-root]")?.hasAttribute("data-unread")).toBe(false);
    expect(q("[data-widgo-launcher]")?.getAttribute("aria-label")).toBe("Close chat");
  });

  it("uses the open and unread labels, replacing {n}", () => {
    const chat = make();
    render(<ChatWidget chat={chat} labels={{ open: "Chat kholnus", unread: "{n} naya" }} />);
    push(chat, 3);
    expect(q("[data-widgo-launcher]")?.getAttribute("aria-label")).toBe("Chat kholnus, 3 naya");
  });

  it("lets the unread label place the open label itself with {open}", () => {
    const chat = make();
    render(<ChatWidget chat={chat} labels={{ unread: "{n} new: {open}" }} />);
    push(chat, 2);
    expect(q("[data-widgo-launcher]")?.getAttribute("aria-label")).toBe("2 new: Open chat");
  });

  it("lets an explicit aria-label win on the primitive", () => {
    const chat = make();
    render(
      <Chat.Root chat={chat}>
        <Chat.Launcher aria-label="Help">?</Chat.Launcher>
      </Chat.Root>,
    );
    push(chat);
    expect(q("[data-widgo-launcher]")?.getAttribute("aria-label")).toBe("Help");
    expect(q("[data-widgo-badge]")?.textContent).toBe("1");
  });

  it("leaves the badge to the child with asChild, but still names the count", () => {
    const chat = make();
    render(
      <Chat.Root chat={chat}>
        <Chat.Launcher asChild>
          <a href="#chat">chat</a>
        </Chat.Launcher>
      </Chat.Root>,
    );
    push(chat);
    expect(q("[data-widgo-badge]")).toBeNull();
    expect(q("a[data-widgo-launcher]")?.getAttribute("aria-label")).toBe("Open chat, 1 unread");
  });
});
