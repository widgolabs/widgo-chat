import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import type { Message } from "../../src/core/types";
import { ChatWidget } from "../../src/react/chat-widget";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

const q = (sel: string) => document.querySelector(sel);

const msg = (over: Partial<Message>): Message => ({
  id: "a",
  role: "assistant",
  content: "hello",
  status: "done",
  createdAt: 0,
  ...over,
});

function widget(feedback: ComponentProps<typeof ChatWidget>["feedback"], messages: Message[]) {
  const chat = createChat({ adapter: controlled().adapter, initialMessages: messages });
  const view = render(<ChatWidget chat={chat} feedback={feedback} />);
  act(() => chat.open());
  return { chat, ...view };
}

describe("feedback", () => {
  it("offers Helpful and Not helpful under a finished assistant reply", () => {
    widget(true, [msg({})]);
    const up = screen.getByRole("button", { name: "Helpful" });
    const down = screen.getByRole("button", { name: "Not helpful" });
    expect(up.getAttribute("aria-pressed")).toBe("false");
    expect(down.getAttribute("aria-pressed")).toBe("false");
    expect(up.closest("[data-widgo-feedback]")).toBeTruthy();
    expect(up.closest("[data-widgo-message]")?.getAttribute("data-role")).toBe("assistant");
  });

  it("keeps the buttons off user and unfinished replies", () => {
    widget(true, [
      msg({ id: "u", role: "user", content: "mine" }),
      msg({ id: "s", status: "streaming" }),
      msg({ id: "p", status: "pending" }),
    ]);
    expect(screen.queryByRole("button", { name: "Helpful" })).toBeNull();
  });

  it("stores the verdict, presses it, and clears it when pressed again", () => {
    const { chat } = widget(true, [msg({})]);
    const up = screen.getByRole("button", { name: "Helpful" });
    fireEvent.click(up);
    expect(chat.getState().messages[0]?.feedback).toBe("up");
    expect(up.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(up);
    expect(chat.getState().messages[0]?.feedback).toBeUndefined();
    expect(up.getAttribute("aria-pressed")).toBe("false");
  });

  it("switches between the two verdicts", () => {
    const { chat } = widget(true, [msg({})]);
    fireEvent.click(screen.getByRole("button", { name: "Helpful" }));
    fireEvent.click(screen.getByRole("button", { name: "Not helpful" }));
    expect(chat.getState().messages[0]?.feedback).toBe("down");
    expect(screen.getByRole("button", { name: "Helpful" }).getAttribute("aria-pressed")).toBe(
      "false",
    );
    expect(screen.getByRole("button", { name: "Not helpful" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("reports each change to onFeedback, including a clear", () => {
    const onFeedback = vi.fn();
    widget({ onFeedback }, [msg({})]);
    fireEvent.click(screen.getByRole("button", { name: "Helpful" }));
    expect(onFeedback).toHaveBeenLastCalledWith(expect.objectContaining({ id: "a" }), "up");
    fireEvent.click(screen.getByRole("button", { name: "Helpful" }));
    expect(onFeedback).toHaveBeenLastCalledWith(expect.objectContaining({ id: "a" }), null);
  });

  it("takes its names from the labels", () => {
    const chat = createChat({ adapter: controlled().adapter, initialMessages: [msg({})] });
    render(<ChatWidget chat={chat} feedback labels={{ helpful: "Útil", notHelpful: "No útil" }} />);
    act(() => chat.open());
    expect(screen.getByRole("button", { name: "Útil" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "No útil" })).toBeTruthy();
  });

  it("renders nothing when off", () => {
    widget(undefined, [msg({})]);
    expect(q("[data-widgo-feedback]")).toBeNull();
    expect(screen.queryByRole("button", { name: "Helpful" })).toBeNull();
  });

  it("plays the pressed animation only when a verdict is set, never on a clear", () => {
    const { chat } = widget(true, [msg({})]);
    const up = screen.getByRole("button", { name: "Helpful" });
    fireEvent.click(up);
    expect(chat.getState().messages[0]?.feedback).toBe("up");
    expect(up.hasAttribute("data-widgo-feedback-play")).toBe(true);
    fireEvent.click(up);
    expect(up.getAttribute("aria-pressed")).toBe("false");
    expect(up.hasAttribute("data-widgo-feedback-play")).toBe(false);
  });

  it("exposes the chosen animation on the root and defaults to pop", () => {
    widget(true, [msg({})]);
    expect(q("[data-widgo-root]")?.getAttribute("data-feedback-animation")).toBe("pop");
    cleanup();

    widget({ animation: "bounce" }, [msg({})]);
    expect(q("[data-widgo-root]")?.getAttribute("data-feedback-animation")).toBe("bounce");
    cleanup();

    widget({ animation: "none", onFeedback: vi.fn() }, [msg({})]);
    expect(q("[data-widgo-root]")?.getAttribute("data-feedback-animation")).toBe("none");
  });

  it("renders six burst particles only while a burst is playing", () => {
    const { chat } = widget({ animation: "burst" }, [msg({})]);
    expect(q("[data-widgo-feedback-particle]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Helpful" }));
    expect(chat.getState().messages[0]?.feedback).toBe("up");
    expect(document.querySelectorAll("[data-widgo-feedback-particle]")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Helpful" }));
    expect(q("[data-widgo-feedback-particle]")).toBeNull();
  });

  it("keeps a pressed verdict pressed while the pointer stays on it", async () => {
    const user = userEvent.setup();
    const onFeedback = vi.fn();
    widget({ onFeedback }, [msg({})]);
    const up = screen.getByRole("button", { name: "Helpful" });
    await user.hover(up);
    await user.click(up);
    // The pointer is still over the control; hover must not repaint the pressed state.
    expect(up.getAttribute("aria-pressed")).toBe("true");
    expect(onFeedback).toHaveBeenLastCalledWith(expect.objectContaining({ id: "a" }), "up");
    await user.click(up);
    expect(up.getAttribute("aria-pressed")).toBe("false");
    expect(onFeedback).toHaveBeenLastCalledWith(expect.objectContaining({ id: "a" }), null);
  });

  it("draws no circle background unless the host asks for one", () => {
    widget(true, [msg({})]);
    expect(q("[data-widgo-root]")?.hasAttribute("data-feedback-background")).toBe(false);
    cleanup();

    widget({ background: true }, [msg({})]);
    expect(q("[data-widgo-root]")?.hasAttribute("data-feedback-background")).toBe(true);
    cleanup();

    widget({ background: false }, [msg({})]);
    expect(q("[data-widgo-root]")?.hasAttribute("data-feedback-background")).toBe(false);
  });

  it("uses a dedicated down path rather than rotating the up glyph", () => {
    widget(true, [msg({})]);
    const up = screen.getByRole("button", { name: "Helpful" }).querySelector("path");
    const down = screen.getByRole("button", { name: "Not helpful" }).querySelector("path");
    expect(up?.getAttribute("d")).toBeTruthy();
    expect(down?.getAttribute("d")).toBeTruthy();
    expect(down?.getAttribute("d")).not.toBe(up?.getAttribute("d"));
    expect(
      screen.getByRole("button", { name: "Not helpful" }).getAttribute("style") ?? "",
    ).not.toMatch(/rotate/);
  });
});
