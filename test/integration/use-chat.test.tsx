import { act, cleanup, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import type { Chat, ChatAdapter, ChatState } from "../../src/core/types";
import { useChatContext } from "../../src/react/context";
import { Root } from "../../src/react/root";
import { Text } from "../../src/react/text";
import { useChat } from "../../src/react/use-chat";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const idle: ChatAdapter = {
  async *send() {},
};

function gatedAdapter() {
  const signals: AbortSignal[] = [];
  const adapter: ChatAdapter = {
    async *send(_req, { signal }) {
      signals.push(signal);
      yield "a";
      await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve()));
    },
  };
  return { adapter, signals };
}

function OpenProbe({ chat }: { chat: Chat }) {
  const open = useChat(chat, (s) => s.open);
  return <p>{open ? "yes" : "no"}</p>;
}

function ObjectProbe({ chat }: { chat: Chat }) {
  const { open } = useChat(chat, (s) => ({ open: s.open }));
  return <p>{String(open)}</p>;
}

function CountingProbe({ chat, onRender }: { chat: Chat; onRender: () => void }) {
  onRender();
  useChat(chat, (s) => s.open);
  return null;
}

function ContextProbe({ chat }: { chat: Chat }) {
  const ctx = useChatContext();
  return (
    <button type="button" onClick={() => ctx.setFullscreen(true)}>
      {ctx.labels.open}|{ctx.labels.close}|{ctx.ids.panel === ctx.ids.title ? "same" : "diff"}|
      {String(ctx.fullscreen)}|{ctx.chat === chat ? "chat" : "other"}
    </button>
  );
}

const selectOpenObject = (s: ChatState) => ({ open: s.open });

function StableObjectProbe({ chat }: { chat: Chat }) {
  const { open } = useChat(chat, selectOpenObject);
  return <p>{String(open)}</p>;
}

function OutsideProbe() {
  useChatContext();
  return null;
}

describe("useChat", () => {
  it("re-renders when the selected value changes", () => {
    const chat = createChat({ adapter: idle });
    render(<OpenProbe chat={chat} />);
    expect(screen.getByText("no")).toBeTruthy();
    act(() => chat.open());
    expect(screen.getByText("yes")).toBeTruthy();
  });

  it("does not re-render for unrelated changes", () => {
    const chat = createChat({ adapter: idle });
    let renders = 0;
    render(<CountingProbe chat={chat} onRender={() => renders++} />);
    const before = renders;
    act(() => chat.expand(true));
    expect(renders).toBe(before);
  });

  it("supports selectors that return a fresh object each call", () => {
    const chat = createChat({ adapter: idle });
    render(<ObjectProbe chat={chat} />);
    act(() => chat.open());
    expect(screen.getByText("true")).toBeTruthy();
  });
});

describe("useChat hydration", () => {
  it("hydrates an object selector without a getServerSnapshot warning", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const chat = createChat({ adapter: idle });
    const container = document.createElement("div");
    container.innerHTML = renderToString(<StableObjectProbe chat={chat} />);
    await act(async () => {
      hydrateRoot(container, <StableObjectProbe chat={chat} />);
    });
    expect(container.textContent).toBe("false");
    expect(error).not.toHaveBeenCalled();
  });
});

describe("Root", () => {
  it("forwards its ref to the root element", () => {
    const chat = createChat({ adapter: idle });
    const ref = createRef<HTMLDivElement>();
    const { container } = render(<Root chat={chat} ref={ref} />);
    expect(ref.current).toBe(container.querySelector("[data-widgo-root]"));
  });

  it("reflects state as data attributes", () => {
    const chat = createChat({ adapter: idle });
    const { container } = render(<Root chat={chat} />);
    const root = container.querySelector("[data-widgo-root]") as HTMLElement;
    expect(root.dataset.state).toBe("closed");
    expect(root.dataset.status).toBe("idle");
    expect(root.dataset.position).toBe("end");
    expect(root.dataset.styled).toBe("true");
    expect(root.hasAttribute("data-expanded")).toBe(false);
    expect(root.hasAttribute("data-fullscreen")).toBe(false);
    act(() => {
      chat.open();
      chat.expand(true);
    });
    expect(root.dataset.state).toBe("open");
    expect(root.hasAttribute("data-expanded")).toBe(true);
  });

  it("honours position and unstyled and spreads rest props", () => {
    const chat = createChat({ adapter: idle });
    const { container } = render(
      <Root chat={chat} position="start" unstyled className="x" id="r" />,
    );
    const root = container.querySelector("[data-widgo-root]") as HTMLElement;
    expect(root.dataset.position).toBe("start");
    expect(root.dataset.styled).toBe("false");
    expect(root.className).toBe("x");
    expect(root.id).toBe("r");
  });

  it("tracks data-status while a request runs", async () => {
    const { adapter } = gatedAdapter();
    const chat = createChat({ adapter });
    const { container } = render(<Root chat={chat} />);
    const root = container.querySelector("[data-widgo-root]") as HTMLElement;
    await act(async () => {
      chat.send("hi");
      await Promise.resolve();
    });
    expect(root.dataset.status).not.toBe("idle");
    await act(async () => chat.stop());
    expect(root.dataset.status).toBe("idle");
  });

  it("aborts the in-flight request on unmount without act warnings", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { adapter, signals } = gatedAdapter();
    const chat = createChat({ adapter });
    const { unmount } = render(<Root chat={chat} />);
    await act(async () => {
      chat.send("hi");
      await Promise.resolve();
    });
    expect(signals[0]?.aborted).toBe(false);
    unmount();
    expect(signals[0]?.aborted).toBe(true);
    await new Promise((r) => setTimeout(r, 10));
    expect(error).not.toHaveBeenCalled();
  });

  it("provides context with labels, ids and fullscreen state", () => {
    const chat = createChat({ adapter: idle });
    const { container } = render(
      <Root chat={chat} labels={{ open: "Namaste" }}>
        <ContextProbe chat={chat} />
      </Root>,
    );
    expect(screen.getByRole("button").textContent).toBe("Namaste|Close chat|diff|false|chat");
    act(() => screen.getByRole("button").click());
    expect(container.querySelector("[data-widgo-root]")?.hasAttribute("data-fullscreen")).toBe(
      true,
    );
  });

  it("makes useChatContext throw outside Root", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<OutsideProbe />)).toThrow("Chat parts must be used inside <Chat.Root>");
  });
});

describe("Text", () => {
  it("linkifies http(s) URLs and keeps trailing punctuation outside", () => {
    const { container } = render(<Text text="see https://a.b/c." />);
    const a = container.querySelector("a") as HTMLAnchorElement;
    expect(a.getAttribute("href")).toBe("https://a.b/c");
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("rel")).toBe("noopener noreferrer");
    expect(a.textContent).toBe("https://a.b/c");
    expect(container.textContent).toBe("see https://a.b/c.");
  });

  it("strips each trailing punctuation character", () => {
    const { container } = render(<Text text="(http://a.b/c), http://d.e?! and http://f.g;" />);
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["http://a.b/c", "http://d.e/", "http://f.g/"]);
    expect(container.textContent).toBe("(http://a.b/c), http://d.e?! and http://f.g;");
  });

  it("renders plain text and non-http schemes without links", () => {
    const { container } = render(<Text text={"javascript:alert(1) ftp://x.y\nline"} />);
    expect(container.querySelector("a")).toBeNull();
    expect(container.textContent).toBe("javascript:alert(1) ftp://x.y\nline");
  });
});
