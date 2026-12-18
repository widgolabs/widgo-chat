import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import type { Chat, Message as MessageType } from "../../src/core/types";
import { Markdown } from "../../src/markdown/index";
import { Announcer } from "../../src/react/announcer";
import { Message } from "../../src/react/message";
import { Messages } from "../../src/react/messages";
import { Root } from "../../src/react/root";
import { controlled } from "../helpers/controlled-adapter";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

function make(initialMessages: MessageType[] = []) {
  const ctl = controlled();
  const chat = createChat({
    adapter: ctl.adapter,
    initialMessages,
    schedule: (flush) => flush(),
  });
  return { chat, ...ctl };
}

const msg = (over: Partial<MessageType>): MessageType => ({
  id: "m",
  role: "assistant",
  content: "",
  status: "done",
  createdAt: 0,
  ...over,
});

const Md = ({ text }: { text: string }) => <b data-md="">{text}</b>;

function List({ chat, ...props }: { chat: Chat } & Partial<React.ComponentProps<typeof Messages>>) {
  return (
    <Root chat={chat}>
      <Messages {...props} />
      <Announcer />
    </Root>
  );
}

describe("Messages", () => {
  it("renders `empty` when there are no messages", () => {
    const { chat } = make();
    render(<List chat={chat} empty={<p>Say hello</p>} />);
    expect(screen.getByText("Say hello")).toBeTruthy();
  });

  it("does not render `empty` once there are messages", () => {
    const { chat } = make([msg({ id: "a", content: "hi" })]);
    render(<List chat={chat} empty={<p>Say hello</p>} />);
    expect(screen.queryByText("Say hello")).toBeNull();
  });

  it("renders messages in order with role and status attributes", () => {
    const { chat } = make([
      msg({ id: "a", role: "user", content: "first" }),
      msg({ id: "b", role: "assistant", content: "second", status: "streaming" }),
    ]);
    const { container } = render(<List chat={chat} />);
    const items = container.querySelectorAll("[data-widgo-message]");
    expect(items).toHaveLength(2);
    expect(items[0]?.getAttribute("data-role")).toBe("user");
    expect(items[0]?.getAttribute("data-status")).toBe("done");
    expect(items[0]?.textContent).toBe("first");
    expect(items[1]?.getAttribute("data-role")).toBe("assistant");
    expect(items[1]?.getAttribute("data-status")).toBe("streaming");
  });

  it("uses `render` for each message when given", () => {
    const { chat } = make([msg({ id: "a", content: "x" })]);
    render(<List chat={chat} render={(m) => <i key={m.id}>custom {m.content}</i>} />);
    expect(screen.getByText("custom x")).toBeTruthy();
  });

  it("forwards its ref and rest props to the scroll container", () => {
    const { chat } = make();
    const ref = { current: null as HTMLDivElement | null };
    render(
      <Root chat={chat}>
        <Messages ref={ref} data-testid="list" />
      </Root>,
    );
    expect(ref.current?.hasAttribute("data-widgo-messages")).toBe(true);
    expect(screen.getByTestId("list")).toBe(ref.current);
  });

  it("shows the typing element while pending and the label while thinking", async () => {
    const { chat, emit } = make();
    const { container } = render(<List chat={chat} />);
    act(() => chat.send("hi"));
    expect(container.querySelector("[data-widgo-typing]")).toBeTruthy();
    await act(async () => emit({ type: "status", label: "Searching" }));
    await settle();
    expect(container.querySelector("[data-widgo-typing]")).toBeNull();
    expect(container.querySelector("[data-widgo-message] [data-widgo-label]")?.textContent).toBe(
      "Searching",
    );
  });

  it("keeps the typing element while thinking without a label", async () => {
    const { chat, emit } = make();
    const { container } = render(<List chat={chat} />);
    act(() => chat.send("hi"));
    await act(async () => emit({ type: "status", label: "" }));
    await settle();
    const message = container.querySelectorAll("[data-widgo-message]")[1];
    expect(message?.getAttribute("data-status")).toBe("thinking");
    expect(message?.querySelector("[data-widgo-typing]")).toBeTruthy();
    expect(message?.querySelector("[data-widgo-label]")).toBeNull();
  });

  it("puts a thinking orb before the dots while pending and before the label while thinking", async () => {
    const { chat, emit } = make();
    const { container } = render(<List chat={chat} />);
    act(() => chat.send("hi"));
    const status = () => container.querySelector("[data-widgo-message] [data-widgo-thinking]");
    expect(status()?.querySelector("[data-widgo-orb]")?.getAttribute("aria-hidden")).toBe("true");
    expect(status()?.querySelector("[data-widgo-typing]")).toBeTruthy();
    await act(async () => emit({ type: "status", label: "Searching" }));
    await settle();
    expect(status()?.querySelector("[data-widgo-orb]")).toBeTruthy();
    expect(status()?.querySelector("[data-widgo-ticker] [data-widgo-label]")?.textContent).toBe(
      "Searching",
    );
    await act(async () => emit("text"));
    await settle();
    expect(status()).toBeNull();
  });

  it("ticks from one label to the next, keeping the old one briefly on its way out", async () => {
    const { chat, emit } = make();
    const { container } = render(<List chat={chat} />);
    act(() => chat.send("hi"));
    await act(async () => emit({ type: "status", label: "Searching" }));
    await settle();
    vi.useFakeTimers();
    await act(async () => {
      emit({ type: "status", label: "Reading" });
      await vi.advanceTimersByTimeAsync(0);
    });
    const labels = () =>
      [...container.querySelectorAll("[data-widgo-ticker] [data-widgo-label]")].map((e) => ({
        text: e.textContent,
        leaving: e.hasAttribute("data-leaving"),
        hidden: e.getAttribute("aria-hidden"),
      }));
    expect(labels()).toEqual([
      { text: "Reading", leaving: false, hidden: null },
      { text: "Searching", leaving: true, hidden: "true" },
    ]);
    act(() => vi.advanceTimersByTime(400));
    expect(labels()).toEqual([{ text: "Reading", leaving: false, hidden: null }]);
  });

  it("renders user text and assistant text as linkified plain text", () => {
    const { chat } = make([msg({ id: "a", content: "see https://example.com/x now" })]);
    render(<List chat={chat} />);
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("https://example.com/x");
  });

  it("links an angle-bracketed URL without the closing bracket", () => {
    const { chat } = make([msg({ id: "a", content: "see <https://example.com/x>." })]);
    const { container } = render(<List chat={chat} />);
    expect(screen.getByRole("link").getAttribute("href")).toBe("https://example.com/x");
    expect(container.querySelector("[data-widgo-message]")?.textContent).toBe(
      "see <https://example.com/x>.",
    );
  });

  it("uses the markdown component for assistant content only", () => {
    const { chat } = make([
      msg({ id: "a", role: "user", content: "mine" }),
      msg({ id: "b", content: "theirs" }),
    ]);
    const { container } = render(
      <Root chat={chat}>
        {chat.getState().messages.map((m) => (
          <Message key={m.id} message={m} markdown={Md} />
        ))}
      </Root>,
    );
    const md = container.querySelectorAll("[data-md]");
    expect(md).toHaveLength(1);
    expect(md[0]?.textContent).toBe("theirs");
  });

  it("renders assistant content with the Root's markdown component by default", () => {
    const { chat } = make([
      msg({ id: "a", role: "user", content: "mine" }),
      msg({ id: "b", content: "theirs" }),
    ]);
    const { container } = render(
      <Root chat={chat} markdown={Md}>
        <Messages />
      </Root>,
    );
    const md = container.querySelectorAll("[data-md]");
    expect(md).toHaveLength(1);
    expect(md[0]?.textContent).toBe("theirs");
  });

  it("shows Retry on error and clicking it calls retry", async () => {
    const { chat, emit } = make();
    render(<List chat={chat} />);
    act(() => chat.send("hi"));
    await act(async () => emit(new Error("boom")));
    await settle();
    const retry = vi.spyOn(chat, "retry");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("marks messages present at first render as mounted, new ones on the next frame", async () => {
    const { chat } = make([msg({ id: "a", content: "old" })]);
    const { container } = render(<List chat={chat} />);
    const first = () => container.querySelectorAll("[data-widgo-message]");
    expect(first()[0]?.hasAttribute("data-mounted")).toBe(true);
    act(() => chat.push({ role: "assistant", content: "new" }));
    expect(first()[1]?.hasAttribute("data-mounted")).toBe(false);
    await waitFor(() => expect(first()[1]?.hasAttribute("data-mounted")).toBe(true));
  });

  it("sticks to the bottom when near it and not when scrolled up", () => {
    let observe: () => void = () => {};
    const original = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(cb: () => void) {
        observe = cb;
      }
      observe() {}
      disconnect() {}
      unobserve() {}
    } as unknown as typeof ResizeObserver;
    try {
      const { chat } = make();
      render(
        <Root chat={chat}>
          <Messages data-testid="list" />
        </Root>,
      );
      const list = screen.getByTestId("list");
      Object.defineProperty(list, "scrollHeight", { value: 1000, configurable: true });
      Object.defineProperty(list, "clientHeight", { value: 200, configurable: true });
      list.scrollTop = 800;
      fireEvent.scroll(list);
      observe();
      expect(list.scrollTop).toBe(1000);
      list.scrollTop = 500;
      fireEvent.scroll(list);
      observe();
      expect(list.scrollTop).toBe(500);
    } finally {
      globalThis.ResizeObserver = original;
    }
  });
});

describe("Announcer", () => {
  const polite = (c: HTMLElement) => c.querySelector('[aria-live="polite"]') as HTMLElement;
  const status = (c: HTMLElement) => c.querySelector('[role="status"]') as HTMLElement;

  it("uses data-widgo-sr regions and no inline styles", () => {
    const { chat } = make();
    const { container } = render(<List chat={chat} />);
    for (const el of [polite(container), status(container)]) {
      expect(el.hasAttribute("data-widgo-sr")).toBe(true);
      expect(el.hasAttribute("style")).toBe(false);
    }
  });

  it("announces assistant text only once the message is done", async () => {
    const { chat, emit, end } = make();
    const { container } = render(<List chat={chat} />);
    act(() => chat.send("hi"));
    await act(async () => emit("Hel"));
    await settle();
    expect(polite(container).textContent).toBe("");
    await act(async () => emit("lo"));
    await settle();
    expect(polite(container).textContent).toBe("");
    await act(async () => end());
    await settle();
    expect(polite(container).textContent).toBe("Hello");
  });

  it("announces the reply as rendered by the Root's Markdown, not raw syntax", async () => {
    const { chat, emit, end } = make();
    const { container } = render(
      <Root chat={chat} markdown={Markdown}>
        <Messages />
        <Announcer />
      </Root>,
    );
    act(() => chat.send("hi"));
    await act(async () => emit("**Hi**, see [the docs](https://example.com)"));
    await act(async () => end());
    await settle();
    const region = polite(container);
    expect(region.textContent).toBe("Hi, see the docs");
    expect(region.querySelector("strong")?.textContent).toBe("Hi");
    // The region is visually hidden, so nothing inside it may take keyboard focus.
    expect(region.querySelector("a")?.tabIndex).toBe(-1);
  });

  it("announces two identical replies in a row as two announcements", async () => {
    const { chat, emit, end } = make();
    const { container } = render(<List chat={chat} />);
    const reply = async () => {
      act(() => chat.send("again"));
      await act(async () => emit("Same answer"));
      await act(async () => end());
      await settle();
      return polite(container).firstElementChild;
    };
    const first = await reply();
    const second = await reply();
    expect(second?.textContent).toBe("Same answer");
    expect(second).not.toBe(first);
  });

  it("announces a message's error when it fails", async () => {
    const { chat, emit } = make();
    const { container } = render(<List chat={chat} />);
    act(() => chat.send("hi"));
    await act(async () => emit(new Error("Network down")));
    await settle();
    expect(polite(container).textContent).toBe("Network down");
  });

  it("does not announce messages that were already done at mount", () => {
    const { chat } = make([msg({ id: "a", content: "old answer" })]);
    const { container } = render(<List chat={chat} />);
    expect(polite(container).textContent).toBe("");
  });

  it("throttles thinking labels to one update per 1500ms and cleans up", async () => {
    vi.useFakeTimers();
    const { chat, emit } = make();
    const { container, unmount } = render(<List chat={chat} />);
    act(() => chat.send("hi"));
    await act(async () => emit({ type: "status", label: "One" }));
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(status(container).textContent).toBe("One");
    await act(async () => emit({ type: "status", label: "Two" }));
    await act(async () => void (await vi.advanceTimersByTimeAsync(500)));
    expect(status(container).textContent).toBe("One");
    await act(async () => void (await vi.advanceTimersByTimeAsync(1100)));
    expect(status(container).textContent).toBe("Two");
    await act(async () => emit({ type: "status", label: "Three" }));
    await act(async () => void (await vi.advanceTimersByTimeAsync(100)));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

let oldRenders = 0;
const Counted = ({ text }: { text: string }) => {
  if (text === "old text") oldRenders++;
  return <span>{text}</span>;
};

describe("Messages identity", () => {
  it("needs no key from a custom render", () => {
    const { chat } = make([msg({ id: "a", content: "x" }), msg({ id: "b", content: "y" })]);
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<List chat={chat} render={(m) => <p data-custom="">{m.content}</p>} />);
    expect(document.querySelectorAll("[data-custom]")).toHaveLength(2);
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
  });

  it("re-renders only the message that changed while streaming", async () => {
    const { chat, emit } = make([msg({ id: "old", content: "old text" })]);
    oldRenders = 0;
    render(<List chat={chat} render={(m) => <Message message={m} markdown={Counted} />} />);
    expect(oldRenders).toBe(1);
    chat.send("hello");
    await settle();
    emit("a");
    await settle();
    emit("b");
    await settle();
    // The reply's Markdown is paced, so the second delta lands within the window.
    await waitFor(() => expect(screen.getByText("ab")).toBeTruthy());
    expect(oldRenders).toBe(1);
  });
});

describe("Message tone", () => {
  const tones = (c: HTMLElement) =>
    [...c.querySelectorAll("[data-widgo-message]")].map((m) => m.getAttribute("data-widgo-tone"));

  it("exposes a valid `data.tone` as a data-widgo-tone attribute", () => {
    const { chat } = make([msg({ id: "a", content: "hi", data: { tone: "safety" } })]);
    const { container } = render(<List chat={chat} />);
    expect(tones(container)).toEqual(["safety"]);
  });

  it.each([
    ["uppercase", "Safety"],
    ["leading digit", "9mm"],
    ["space", "has space"],
    ["too long", "a".repeat(33)],
    ["empty string", ""],
    ["not a string", 42],
  ])("ignores an invalid tone (%s)", (_name, tone) => {
    const { chat } = make([msg({ id: "a", content: "hi", data: { tone } })]);
    const { container } = render(<List chat={chat} />);
    expect(tones(container)).toEqual([null]);
  });

  it("exposes no attribute when the message has no tone", () => {
    const { chat } = make([msg({ id: "a", content: "hi" })]);
    const { container } = render(<List chat={chat} />);
    expect(tones(container)).toEqual([null]);
  });

  it("renders a message restored with `data: null` and no tone", () => {
    // Storage round-trips can hand back an explicit null, which the types don't model.
    const data = null as unknown as Record<string, unknown>;
    const { chat } = make([msg({ id: "a", content: "hi", data })]);
    const { container } = render(<List chat={chat} />);
    expect(container.textContent).toContain("hi");
    expect(tones(container)).toEqual([null]);
  });

  it("picks up a tone that arrives as a data chunk mid-stream, and drops it when it turns invalid", async () => {
    const { chat, emit } = make();
    const { container } = render(<List chat={chat} />);
    act(() => chat.send("help"));
    const reply = () => container.querySelectorAll("[data-widgo-message]")[1];
    expect(reply()?.getAttribute("data-widgo-tone")).toBeNull();
    await act(async () => emit({ type: "data", key: "tone", value: "fallback" }));
    await settle();
    expect(reply()?.getAttribute("data-widgo-tone")).toBe("fallback");
    await act(async () => emit({ type: "data", key: "tone", value: "Safety" }));
    await settle();
    expect(reply()?.getAttribute("data-widgo-tone")).toBeNull();
  });
});
