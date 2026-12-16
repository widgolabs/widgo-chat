import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import type { Message } from "../../src/core/types";
import { ChatWidget } from "../../src/react/chat-widget";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

const view = () => document.querySelector("[data-widgo-view]")?.getAttribute("data-widgo-view");

const conversations = [
  {
    id: "visiting",
    title: "Visiting hours",
    preview: "9am to 8pm every day, including weekends",
    updatedAt: Date.now() - 5 * 60_000,
    unread: true,
  },
  {
    id: "pharmacy",
    title: "Pharmacy",
    preview: "Lift B, level 2",
    updatedAt: Date.now() - 3 * 3_600_000,
  },
  {
    id: "parking",
    title: "Parking",
    preview: "Free for the first hour",
    updatedAt: Date.now() - 2 * 86_400_000,
  },
];

const loaded: Message[] = [
  { id: "u1", role: "user", content: "When can we visit?", status: "done", createdAt: 0 },
  {
    id: "a1",
    role: "assistant",
    content: "9am to 8pm every day.",
    status: "done",
    createdAt: 0,
  },
];

function setup(
  options: { initialMessages?: Message[]; subtitle?: boolean; withHome?: boolean } = {},
) {
  const chat = createChat({
    adapter: controlled().adapter,
    schedule: (flush) => flush(),
    initialMessages: options.initialMessages,
  });
  const onSelectConversation = vi.fn((id: string, c: typeof chat) => {
    if (id === "visiting") c.load(loaded);
  });
  const home = {
    title: "Hey there 👋\nHow can we help?",
    subtitle: options.subtitle === false ? undefined : "Ask about visiting, wards or parking.",
    conversations,
    onSelectConversation,
  };
  render(<ChatWidget chat={chat} home={options.withHome === false ? undefined : home} />);
  act(() => chat.open());
  return { chat, onSelectConversation };
}

describe("Home view", () => {
  it("opens on home while there are no messages, keeping the header", () => {
    setup();
    expect(view()).toBe("home");
    expect(document.querySelector("[data-widgo-header]")).toBeTruthy();
    expect(document.querySelector("[data-widgo-home-title]")?.textContent).toBe(
      "Hey there 👋\nHow can we help?",
    );
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("orders the title, subtitle, start row and conversations row", () => {
    setup();
    const home = document.querySelector("[data-widgo-home]");
    const parts = [
      ...(home?.querySelectorAll("[data-widgo-home-head], [data-widgo-home-row]") ?? []),
    ];
    expect(parts.map((p) => (p.hasAttribute("data-widgo-home-head") ? "head" : "row"))).toEqual([
      "head",
      "row",
      "row",
    ]);
    expect(parts[1]?.textContent).toContain("Start a conversation");
    expect(parts[2]?.textContent).toContain("Conversations");
    expect(parts[2]?.textContent).toContain("3");
  });

  it("omits the subtitle when the host leaves it out", () => {
    setup({ subtitle: false });
    expect(document.querySelector("[data-widgo-home-subtitle]")).toBeNull();
  });

  it("Start a conversation switches to the chat and focuses the input", async () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: /Start a conversation/ }));
    expect(view()).toBe("chat");
    await waitFor(() =>
      expect(document.activeElement).toBe(document.querySelector("[data-widgo-input]")),
    );
  });

  it("opens the conversations list and loads a picked conversation through chat.load", async () => {
    const { chat, onSelectConversation } = setup();
    fireEvent.click(document.querySelector('[data-widgo-home-row="conversations"]') as Element);
    expect(view()).toBe("conversations");

    const list = screen.getByRole("list", { name: "Conversations" });
    expect(list.querySelectorAll("[data-widgo-conversation]")).toHaveLength(3);
    const first = screen.getByRole("button", { name: /Visiting hours/ });
    expect(first.textContent).toContain("9am to 8pm every day");
    expect(first.textContent).toContain("5m");
    expect(first.querySelector("[data-widgo-conversation-unread]")).toBeTruthy();
    expect(document.activeElement).toBe(first);

    fireEvent.click(first);
    expect(onSelectConversation).toHaveBeenCalledWith("visiting", chat);
    expect(chat.getState().messages).toEqual(loaded);
    expect(view()).toBe("chat");
    expect(
      document.querySelector('[data-widgo-message][data-role="assistant"]')?.textContent,
    ).toContain("9am to 8pm every day.");
    await waitFor(() =>
      expect(document.activeElement).toBe(document.querySelector("[data-widgo-input]")),
    );
  });

  it("offers a back button in the chat and conversations views and returns home", async () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: /Start a conversation/ }));
    const back = screen.getByRole("button", { name: "Back" });
    expect(back.hasAttribute("data-widgo-back")).toBe(true);
    fireEvent.click(back);
    expect(view()).toBe("home");
    await waitFor(() =>
      expect(document.activeElement).toBe(document.querySelector("[data-widgo-home-title]")),
    );

    fireEvent.click(document.querySelector('[data-widgo-home-row="conversations"]') as Element);
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(view()).toBe("home");
  });

  it("opens on the chat when there are already messages, with home still reachable", () => {
    setup({ initialMessages: loaded });
    expect(view()).toBe("chat");
    expect(
      document.querySelector('[data-widgo-message][data-role="assistant"]')?.textContent,
    ).toContain("9am to 8pm every day.");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(view()).toBe("home");
  });

  it("adds no home view or back button without the home option", () => {
    setup({ withHome: false });
    expect(view()).toBe("chat");
    expect(document.querySelector("[data-widgo-home]")).toBeNull();
    expect(document.querySelector("[data-widgo-back]")).toBeNull();
  });
});
