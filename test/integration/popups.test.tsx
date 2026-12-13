import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import { ChatWidget } from "../../src/react/chat-widget";
import { Chat } from "../../src/react/namespace";
import { controlled } from "../helpers/controlled-adapter";

const q = (sel: string) => document.querySelector(sel);
const qa = (sel: string) => [...document.querySelectorAll(sel)];
const texts = () => qa("[data-widgo-popup] [data-widgo-preview]").map((e) => e.textContent);

const make = (ctl = controlled()) =>
  createChat({ adapter: ctl.adapter, schedule: (f: () => void) => f() });
type Store = ReturnType<typeof make>;
const say = (chat: Store, content: string) => act(() => chat.push({ role: "assistant", content }));
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("popups", () => {
  it("shows a plain-text preview when an assistant message arrives while closed", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    expect(qa("[data-widgo-popup]")).toHaveLength(0);
    say(chat, "Hi! **Need help** with [visiting](https://x.y)?");
    expect(texts()).toEqual(["Hi! Need help with visiting?"]);
    // Above the launcher, outside the panel, so it is visible while the panel is closed.
    expect(q("[data-widgo-panel] [data-widgo-popups]")).toBeNull();
    expect(q("[data-widgo-root] > [data-widgo-popups]")).not.toBeNull();
  });

  it("does not pop up for initial messages, user messages, open chats or empty text", () => {
    const chat = createChat({
      adapter: controlled().adapter,
      initialMessages: [{ id: "a", role: "assistant", content: "x", status: "done", createdAt: 0 }],
    });
    render(<ChatWidget chat={chat} />);
    act(() => chat.push({ role: "user", content: "me" }));
    say(chat, "   ");
    act(() => chat.open());
    say(chat, "while open");
    expect(qa("[data-widgo-popup]")).toHaveLength(0);
  });

  it("pops up for a streamed reply that finishes after the panel was closed", async () => {
    const ctl = controlled();
    const chat = make(ctl);
    render(<ChatWidget chat={chat} />);
    act(() => {
      chat.open();
      chat.send("hi");
    });
    await act(async () => {
      ctl.emit("Visiting hours are 9 to 8.");
      await vi.advanceTimersByTimeAsync(0);
    });
    act(() => chat.close());
    expect(qa("[data-widgo-popup]")).toHaveLength(0);
    await act(async () => {
      ctl.end();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(texts()).toEqual(["Visiting hours are 9 to 8."]);
  });

  it("keeps at most two, replacing the oldest, with the newest last (nearest the launcher)", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    say(chat, "one");
    say(chat, "two");
    say(chat, "three");
    expect(texts()).toEqual(["two", "three"]);
  });

  it("opens the chat on click, clearing every popup and the badge", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    say(chat, "one");
    say(chat, "two");
    fireEvent.click(qa("[data-widgo-preview]")[0] as Element);
    expect(chat.getState()).toMatchObject({ open: true, unread: 0 });
    expect(qa("[data-widgo-popup]")).toHaveLength(0);
  });

  it("dismisses one popup with its × button, named by the dismiss label", () => {
    const chat = make();
    render(<ChatWidget chat={chat} labels={{ dismiss: "Hataunus" }} />);
    say(chat, "one");
    say(chat, "two");
    const buttons = qa("[data-widgo-dismiss]");
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["Hataunus", "Hataunus"]);
    fireEvent.click(buttons[1] as Element);
    expect(texts()).toEqual(["one"]);
    // Dismissing is not reading: the badge keeps counting.
    expect(chat.getState()).toMatchObject({ open: false, unread: 2 });
  });

  it("hides itself after 8 seconds", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    say(chat, "one");
    advance(7999);
    expect(texts()).toEqual(["one"]);
    advance(1);
    expect(texts()).toEqual([]);
  });

  it("pauses the timer while hovered and resumes with the time that was left", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    say(chat, "one");
    advance(5000);
    fireEvent.pointerEnter(q("[data-widgo-popups]") as Element, { pointerType: "mouse" });
    advance(20_000);
    expect(texts()).toEqual(["one"]);
    fireEvent.pointerLeave(q("[data-widgo-popups]") as Element, { pointerType: "mouse" });
    advance(2999);
    expect(texts()).toEqual(["one"]);
    advance(1);
    expect(texts()).toEqual([]);
  });

  it("pauses the timer while a popup has focus", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    say(chat, "one");
    const preview = q("[data-widgo-preview]") as HTMLElement;
    act(() => preview.focus());
    advance(20_000);
    expect(texts()).toEqual(["one"]);
    act(() => preview.blur());
    advance(8000);
    expect(texts()).toEqual([]);
  });

  it("pauses the timer while the tab is hidden", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    say(chat, "one");
    const setHidden = (hidden: boolean) =>
      act(() => {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          get: () => (hidden ? "hidden" : "visible"),
        });
        document.dispatchEvent(new Event("visibilitychange"));
      });
    setHidden(true);
    advance(60_000);
    expect(texts()).toEqual(["one"]);
    setHidden(false);
    advance(8000);
    expect(texts()).toEqual([]);
  });

  it("dismisses the focused popup on Esc and returns focus to the launcher", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    say(chat, "one");
    const preview = q("[data-widgo-preview]") as HTMLElement;
    act(() => preview.focus());
    fireEvent.keyDown(preview, { key: "Escape" });
    expect(texts()).toEqual([]);
    expect(document.activeElement).toBe(q("[data-widgo-launcher]"));
  });

  it("announces each popup once through a polite live region", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    const region = q('[data-widgo-popups] [data-widgo-sr][aria-live="polite"]');
    expect(region).not.toBeNull();
    expect(region?.textContent).toBe("");
    say(chat, "**one**");
    expect(region?.textContent).toBe("one");
    say(chat, "two");
    expect(region?.textContent).toBe("two");
    // The popups themselves are not live, so nothing is read twice.
    expect(q("[data-widgo-popup][aria-live]")).toBeNull();
  });

  it("clears popups when the conversation is reset", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    say(chat, "one");
    act(() => chat.reset());
    expect(qa("[data-widgo-popup]")).toHaveLength(0);
  });

  it("renders nothing with popups={false}", () => {
    const chat = make();
    render(<ChatWidget chat={chat} popups={false} />);
    say(chat, "one");
    expect(q("[data-widgo-popups]")).toBeNull();
    // The badge is independent of popups.
    expect(q("[data-widgo-badge]")?.textContent).toBe("1");
  });

  it("is a primitive for compound users that forwards its ref and props", () => {
    const chat = make();
    const ref = { current: null as HTMLDivElement | null };
    render(
      <Chat.Root chat={chat}>
        <Chat.Popups ref={ref} className="mine" />
        <Chat.Launcher>?</Chat.Launcher>
      </Chat.Root>,
    );
    say(chat, "one");
    expect(ref.current?.getAttribute("data-widgo-popups")).toBe("");
    expect(ref.current?.classList.contains("mine")).toBe(true);
    expect(texts()).toEqual(["one"]);
  });

  it("waits for the exit transition before removing a dismissed popup", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    say(chat, "one");
    const popup = q("[data-widgo-popup]") as HTMLElement;
    expect(popup.getAttribute("data-state")).toBe("closed");
    advance(16);
    expect(popup.getAttribute("data-state")).toBe("open");
    // A real stylesheet gives the popup a transition; happy-dom has none, so fake one.
    const real = window.getComputedStyle;
    vi.stubGlobal("getComputedStyle", (el: Element) =>
      el === popup ? ({ transitionDuration: "0.2s" } as CSSStyleDeclaration) : real(el),
    );
    fireEvent.click(q("[data-widgo-dismiss]") as Element);
    expect(popup.getAttribute("data-state")).toBe("closed");
    expect(popup.isConnected).toBe(true);
    // A bubbling transitionend from a child is not the popup's own exit.
    act(() => {
      popup.firstElementChild?.dispatchEvent(new Event("transitionend", { bubbles: true }));
    });
    expect(popup.isConnected).toBe(true);
    act(() => {
      popup.dispatchEvent(new Event("transitionend", { bubbles: true }));
    });
    expect(popup.isConnected).toBe(false);
  });

  it("removes a leaving popup even if transitionend never fires", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    say(chat, "one");
    const popup = q("[data-widgo-popup]") as HTMLElement;
    const real = window.getComputedStyle;
    vi.stubGlobal("getComputedStyle", (el: Element) =>
      el === popup ? ({ transitionDuration: "0.2s" } as CSSStyleDeclaration) : real(el),
    );
    advance(8000);
    expect(popup.isConnected).toBe(true);
    expect(popup.inert).toBe(true);
    advance(400);
    expect(popup.isConnected).toBe(false);
  });

  it("does not pause for a touch, which never sends a matching leave", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    say(chat, "one");
    fireEvent.pointerEnter(q("[data-widgo-popups]") as Element, { pointerType: "touch" });
    advance(8000);
    expect(texts()).toEqual([]);
  });

  it("does not stay paused when the focused popup goes away without a focusout", () => {
    // Firefox and WebKit fire no focusout when a focused element is removed or made inert.
    const real = EventTarget.prototype.addEventListener;
    vi.spyOn(EventTarget.prototype, "addEventListener").mockImplementation(function (
      this: EventTarget,
      type: string,
      ...rest: [EventListenerOrEventListenerObject | null, (boolean | AddEventListenerOptions)?]
    ) {
      if (type === "focusout") return;
      real.call(this, type, ...rest);
    });
    try {
      const chat = make();
      render(<ChatWidget chat={chat} />);
      say(chat, "one");
      const preview = q("[data-widgo-preview]") as HTMLElement;
      act(() => preview.focus());
      fireEvent.click(preview);
      act(() => chat.close());
      act(() => (document.activeElement as HTMLElement | null)?.blur());
      say(chat, "two");
      advance(8000);
      expect(texts()).toEqual([]);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("shows a greeting pushed before the widget mounted", () => {
    const chat = make();
    chat.push({ role: "assistant", content: "early one" });
    chat.push({ role: "assistant", content: "early two" });
    chat.push({ role: "assistant", content: "**early three**" });
    render(<ChatWidget chat={chat} />);
    expect(texts()).toEqual(["early two", "early three"]);
  });

  it("moves focus to the next popup when the focused one is replaced", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    say(chat, "one");
    say(chat, "two");
    act(() => (qa("[data-widgo-preview]")[0] as HTMLElement).focus());
    say(chat, "three");
    expect(document.activeElement?.textContent).toBe("two");
  });

  it("shortens a long preview's accessible name", () => {
    const chat = make();
    render(<ChatWidget chat={chat} />);
    say(chat, "word ".repeat(80));
    const name = q("[data-widgo-preview]")?.getAttribute("aria-label") ?? "";
    expect(name.length).toBeLessThanOrEqual(141);
    expect(name.endsWith("…")).toBe(true);
    say(chat, "short");
    expect(qa("[data-widgo-preview]")[1]?.hasAttribute("aria-label")).toBe(false);
  });

  it("works under StrictMode", () => {
    const chat = make();
    render(
      <StrictMode>
        <ChatWidget chat={chat} />
      </StrictMode>,
    );
    say(chat, "one");
    expect(texts()).toEqual(["one"]);
    advance(8000);
    expect(texts()).toEqual([]);
  });

  it("leaves no timers behind after unmounting", () => {
    const chat = make();
    const { unmount } = render(<ChatWidget chat={chat} />);
    say(chat, "one");
    advance(16);
    fireEvent.click(q("[data-widgo-dismiss]") as Element);
    say(chat, "two");
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
