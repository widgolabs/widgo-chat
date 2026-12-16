import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import type { Message } from "../../src/core/types";
import { ChatWidget } from "../../src/react/chat-widget";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

const q = (sel: string) => document.querySelector(sel);
const qa = (sel: string) => [...document.querySelectorAll(sel)];

const OLDER: Message = {
  id: "older",
  role: "assistant",
  content: "Pick a topic",
  status: "done",
  createdAt: 0,
  options: [{ label: "Track", value: "track-order" }, { label: "Returns" }],
};

const LATEST: Message = {
  id: "latest",
  role: "assistant",
  content: "Anything else?",
  status: "done",
  createdAt: 0,
  options: [{ label: "Yes" }, { label: "No" }],
};

function widget() {
  const chat = createChat({
    adapter: controlled().adapter,
    initialMessages: [
      { id: "u", role: "user", content: "help", status: "done", createdAt: 0 },
      OLDER,
      LATEST,
    ],
  });
  const view = render(<ChatWidget chat={chat} />);
  act(() => chat.open());
  return { chat, ...view };
}

describe("options inside a reply", () => {
  it("renders full-width option buttons inside the assistant bubble", () => {
    widget();
    const groups = qa("[data-widgo-options]");
    expect(groups).toHaveLength(2);
    for (const g of groups) expect(g.closest("[data-widgo-message]")).toBeTruthy();
    expect(qa("[data-widgo-option]").map((b) => b.textContent)).toEqual([
      "Track",
      "Returns",
      "Yes",
      "No",
    ]);
    for (const b of qa("[data-widgo-option]")) expect(b.getAttribute("type")).toBe("button");
  });

  it("only lets the newest assistant options be clicked", () => {
    widget();
    const older = screen.getByRole("button", { name: "Track" }) as HTMLButtonElement;
    const latest = screen.getByRole("button", { name: "Yes" }) as HTMLButtonElement;
    expect(older.disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Returns" }).hasAttribute("disabled")).toBe(true);
    expect(latest.disabled).toBe(false);
    expect(screen.getByRole("button", { name: "No" }).hasAttribute("disabled")).toBe(false);
  });

  it("sends the value, falling back to the label", () => {
    const { chat } = widget();
    const send = vi.spyOn(chat, "send");
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    expect(send).toHaveBeenLastCalledWith("Yes");
    // The click made the older reply history, so its options are pressed but now disabled.
    const yes = screen.getByRole("button", { name: "Yes" });
    expect(yes.getAttribute("aria-pressed")).toBe("true");
    expect(yes).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "No" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("sends an explicit value when one exists", () => {
    const chat = createChat({ adapter: controlled().adapter, initialMessages: [OLDER] });
    render(<ChatWidget chat={chat} />);
    act(() => chat.open());
    const send = vi.spyOn(chat, "send");
    fireEvent.click(screen.getByRole("button", { name: "Track" }));
    expect(send).toHaveBeenLastCalledWith("track-order");
  });

  it("ignores a click on an older reply's disabled options", () => {
    const { chat } = widget();
    const send = vi.spyOn(chat, "send");
    fireEvent.click(screen.getByRole("button", { name: "Track" }));
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps the options hidden for a reply without any", () => {
    const chat = createChat({
      adapter: controlled().adapter,
      initialMessages: [
        { id: "plain", role: "assistant", content: "hi", status: "done", createdAt: 0 },
      ],
    });
    render(<ChatWidget chat={chat} />);
    expect(q("[data-widgo-options]")).toBeNull();
  });

  it("keeps the widget up when an options chunk carries a non-option item", async () => {
    const ctl = controlled();
    const chat = createChat({ adapter: ctl.adapter, schedule: (flush) => flush() });
    render(<ChatWidget chat={chat} />);
    act(() => chat.open());
    act(() => chat.send("help"));
    await act(async () => {
      ctl.emit({
        type: "options",
        items: ["Track", { x: 1 }] as unknown as string[],
      });
      ctl.end();
    });
    expect(qa("[data-widgo-option]").map((b) => b.textContent)).toEqual(["Track"]);
  });
});
