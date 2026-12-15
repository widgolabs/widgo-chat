import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import type { Chat, ChatAdapter } from "../../src/core/types";
import { Close, Expand, Header, Title } from "../../src/react/header";
import { Launcher } from "../../src/react/launcher";
import { Panel } from "../../src/react/panel";
import { Root } from "../../src/react/root";

const idle: ChatAdapter = {
  async *send() {},
};

const proto = HTMLDialogElement.prototype;
const original = { show: proto.show, showModal: proto.showModal, close: proto.close };
const originalMatchMedia = window.matchMedia;
let media: Record<string, boolean>;
let calls: { show: number; showModal: number; close: number };

beforeEach(() => {
  media = {};
  calls = { show: 0, showModal: 0, close: 0 };
  proto.show = function (this: HTMLDialogElement) {
    calls.show++;
    this.setAttribute("open", "");
  };
  proto.showModal = function (this: HTMLDialogElement) {
    calls.showModal++;
    this.setAttribute("open", "");
  };
  proto.close = function (this: HTMLDialogElement) {
    calls.close++;
    this.removeAttribute("open");
  };
  window.matchMedia = ((query: string) =>
    ({
      matches: media[query] ?? false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }) as unknown as MediaQueryList) as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  proto.show = original.show;
  proto.showModal = original.showModal;
  proto.close = original.close;
  window.matchMedia = originalMatchMedia;
});

function Widget({ chat, asChild = false }: { chat: Chat; asChild?: boolean }) {
  return (
    <>
      <button type="button">host page</button>
      <Root chat={chat} data-testid="root">
        {asChild ? (
          <Launcher asChild>
            <button type="button">Help</button>
          </Launcher>
        ) : (
          <Launcher />
        )}
        <Panel data-testid="panel">
          <Header>
            <Title>Support</Title>
            <Expand />
            <Close />
          </Header>
          <textarea data-widgo-input="" aria-label="message" />
        </Panel>
      </Root>
    </>
  );
}

function setup(props: { asChild?: boolean } = {}) {
  const chat = createChat({ adapter: idle });
  render(<Widget chat={chat} {...props} />);
  const panel = screen.getByTestId("panel");
  const input = screen.getByLabelText("message");
  return { chat, panel, input, root: screen.getByTestId("root") };
}

const launcher = () => screen.getByRole("button", { name: /^(Open|Close) chat$/ });
const esc = (el: Element) => fireEvent.keyDown(el, { key: "Escape" });

describe("Launcher", () => {
  it("has aria-expanded, aria-controls and the open label, and toggles the panel", () => {
    const { chat, panel } = setup();
    const btn = screen.getByRole("button", { name: "Open chat" });
    expect(btn.hasAttribute("data-widgo-launcher")).toBe(true);
    expect(btn.getAttribute("type")).toBe("button");
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    expect(btn.getAttribute("aria-controls")).toBe(panel.id);
    expect(panel.id).not.toBe("");

    fireEvent.click(btn);
    expect(chat.getState().open).toBe(true);
    expect(btn.getAttribute("aria-expanded")).toBe("true");
    expect(btn.getAttribute("aria-label")).toBe("Close chat");

    fireEvent.click(btn);
    expect(chat.getState().open).toBe(false);
  });

  it("with asChild, renders the child and still receives focus back on close", async () => {
    const { chat, input } = setup({ asChild: true });
    const help = screen.getByRole("button", { name: "Open chat" });
    expect(help.textContent).toBe("Help");
    expect(help.hasAttribute("data-widgo-launcher")).toBe(true);
    fireEvent.click(help);
    expect(chat.getState().open).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(input));
    esc(input);
    expect(document.activeElement).toBe(help);
  });

  it("runs the host onClick and skips toggling when it prevents default", () => {
    const chat = createChat({ adapter: idle });
    const onClick = vi.fn((e: { preventDefault(): void }) => e.preventDefault());
    render(
      <Root chat={chat}>
        <Launcher onClick={onClick} />
      </Root>,
    );
    const btn = screen.getByRole("button");
    fireEvent(btn, createEvent.click(btn, { cancelable: true }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(chat.getState().open).toBe(false);
  });
});

describe("Panel", () => {
  it("is a dialog labelled by the title, inert and closed while closed", () => {
    const { panel } = setup();
    expect(panel.tagName).toBe("DIALOG");
    expect(panel.hasAttribute("data-widgo-panel")).toBe(true);
    const title = screen.getByRole("heading", { level: 2, name: "Support", hidden: true });
    expect(title.id).not.toBe("");
    expect(panel.getAttribute("aria-labelledby")).toBe(title.id);
    expect(panel.getAttribute("data-state")).toBe("closed");
    expect(panel.hasAttribute("inert")).toBe(true);
    expect(panel.hasAttribute("open")).toBe(false);
  });

  it("opens with show() on desktop and sets data-state=open on the next frame", async () => {
    const { chat, panel, root } = setup();
    act(() => chat.open());
    expect(calls).toMatchObject({ show: 1, showModal: 0 });
    expect(panel.hasAttribute("open")).toBe(true);
    expect(panel.hasAttribute("inert")).toBe(false);
    expect(root.hasAttribute("data-fullscreen")).toBe(false);
    await waitFor(() => expect(panel.getAttribute("data-state")).toBe("open"));
  });

  it("opens fullscreen with showModal() below 640px", () => {
    media["(max-width: 639px)"] = true;
    const { chat, root } = setup();
    act(() => chat.open());
    expect(calls).toMatchObject({ show: 0, showModal: 1 });
    expect(root.hasAttribute("data-fullscreen")).toBe(true);
  });

  it("decides fullscreen at open time, not on resize", () => {
    const { chat, root } = setup();
    act(() => chat.open());
    media["(max-width: 639px)"] = true;
    act(() => chat.expand(true));
    expect(root.hasAttribute("data-fullscreen")).toBe(false);
    act(() => chat.close());
    act(() => chat.open());
    expect(root.hasAttribute("data-fullscreen")).toBe(true);
  });

  it("focuses the composer once the panel is visible, except on coarse pointers", async () => {
    const { chat, panel, input } = setup();
    act(() => chat.open());
    // Not yet: the panel is still visibility:hidden, where a real browser would refuse focus.
    expect(document.activeElement).not.toBe(input);
    await waitFor(() => expect(panel.getAttribute("data-state")).toBe("open"));
    expect(document.activeElement).toBe(input);
    act(() => chat.close());

    media["(pointer: coarse)"] = true;
    (document.activeElement as HTMLElement | null)?.blur();
    act(() => chat.open());
    await waitFor(() => expect(panel.getAttribute("data-state")).toBe("open"));
    expect(document.activeElement).not.toBe(input);
  });

  it("on close sets data-state=closed and inert, then closes the dialog", async () => {
    const { chat, panel } = setup();
    act(() => chat.open());
    await waitFor(() => expect(panel.getAttribute("data-state")).toBe("open"));
    act(() => chat.close());
    expect(panel.getAttribute("data-state")).toBe("closed");
    expect(panel.hasAttribute("inert")).toBe(true);
    await waitFor(() => expect(calls.close).toBe(1));
    expect(panel.hasAttribute("open")).toBe(false);
  });

  it("closes the dialog on its own transitionend, not a child's", () => {
    const { chat, panel, input } = setup();
    panel.style.transitionDuration = "200ms";
    act(() => chat.open());
    act(() => chat.close());
    fireEvent.transitionEnd(input);
    expect(calls.close).toBe(0);
    fireEvent.transitionEnd(panel);
    expect(calls.close).toBe(1);
  });

  it("falls back to closing after 400ms when no transitionend arrives", () => {
    vi.useFakeTimers();
    try {
      const { chat, panel } = setup();
      panel.style.transitionDuration = "200ms";
      act(() => chat.open());
      act(() => chat.close());
      act(() => vi.advanceTimersByTime(399));
      expect(calls.close).toBe(0);
      act(() => vi.advanceTimersByTime(1));
      expect(calls.close).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("closes the dialog immediately when there is no transition", () => {
    const { chat, panel } = setup();
    panel.style.transitionDuration = "0s";
    act(() => chat.open());
    act(() => chat.close());
    expect(calls.close).toBe(1);
  });

  it("falls back to the open attribute where dialog methods are missing (jsdom)", () => {
    const p = proto as Partial<HTMLDialogElement>;
    delete p.show;
    delete p.showModal;
    delete p.close;
    const { chat, panel } = setup();
    expect(() => act(() => chat.open())).not.toThrow();
    expect(panel.hasAttribute("open")).toBe(true);
    expect(() => act(() => chat.close())).not.toThrow();
    expect(panel.hasAttribute("open")).toBe(false);
  });

  it("clears data-fullscreen once the close finishes, not before", () => {
    media["(max-width: 639px)"] = true;
    const { chat, panel, root } = setup();
    panel.style.transitionDuration = "200ms";
    act(() => chat.open());
    act(() => chat.close());
    expect(root.hasAttribute("data-fullscreen")).toBe(true);
    act(() => {
      fireEvent.transitionEnd(panel);
    });
    expect(root.hasAttribute("data-fullscreen")).toBe(false);
  });

  it("ignores an open prop so only the store drives the dialog", () => {
    const chat = createChat({ adapter: idle });
    const props = { open: true } as object;
    render(
      <Root chat={chat}>
        <Panel data-testid="p" {...props} />
      </Root>,
    );
    expect(screen.getByTestId("p").hasAttribute("open")).toBe(false);
    expect(calls.close).toBe(0);
    // @ts-expect-error `open` is not a Panel prop
    void (<Panel open />);
  });

  it("routes the dialog cancel event to chat.close()", () => {
    const { chat, panel } = setup();
    act(() => chat.open());
    const cancel = createEvent("cancel", panel, { bubbles: false, cancelable: true });
    fireEvent(panel, cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(chat.getState().open).toBe(false);
  });
});

describe("Sheet", () => {
  it("is the default mobile mode", () => {
    const chat = createChat({ adapter: idle });
    render(
      <Root chat={chat}>
        <Panel>
          <Header>
            <Title>Support</Title>
          </Header>
        </Panel>
      </Root>,
    );
    expect(document.querySelector("[data-widgo-root]")?.getAttribute("data-mobile")).toBe("sheet");
    expect(document.querySelector("[data-widgo-sheet-handle]")).not.toBeNull();
  });

  it("adds a decorative handle and closes when the backdrop (the panel itself) is tapped", () => {
    media["(max-width: 639px)"] = true;
    const chat = createChat({ adapter: idle });
    render(
      <Root chat={chat} mobile="sheet">
        <Panel data-testid="panel">
          <Header>
            <Title>Support</Title>
            <Close />
          </Header>
        </Panel>
      </Root>,
    );
    const panel = screen.getByTestId("panel");
    expect(document.querySelector("[data-widgo-root]")?.getAttribute("data-mobile")).toBe("sheet");
    const handle = panel.querySelector("[data-widgo-sheet-handle]");
    expect(handle?.getAttribute("aria-hidden")).toBe("true");

    act(() => chat.open());
    expect(chat.getState().open).toBe(true);
    fireEvent.click(panel);
    expect(chat.getState().open).toBe(false);
  });

  it("ignores clicks inside the panel, and a fullscreen panel has no handle", () => {
    media["(max-width: 639px)"] = true;
    const chat = createChat({ adapter: idle });
    render(
      <Root chat={chat} mobile="sheet">
        <Panel>
          <Header>
            <Title>Support</Title>
          </Header>
        </Panel>
      </Root>,
    );
    act(() => chat.open());
    fireEvent.click(screen.getByRole("heading", { name: "Support" }));
    expect(chat.getState().open).toBe(true);

    cleanup();
    const full = createChat({ adapter: idle });
    render(
      <Root chat={full} mobile="fullscreen">
        <Panel>
          <Header>
            <Title>Support</Title>
          </Header>
        </Panel>
      </Root>,
    );
    expect(document.querySelector("[data-widgo-sheet-handle]")).toBeNull();
  });
});

describe("Mobile viewport", () => {
  const define = (key: string, value: unknown) => {
    const original = Object.getOwnPropertyDescriptor(window, key);
    Object.defineProperty(window, key, { configurable: true, value });
    return () => {
      if (original) Object.defineProperty(window, key, original);
      else Reflect.deleteProperty(window, key);
    };
  };

  it("pins the page at its scroll offset while a small-screen panel is open, then restores it", () => {
    media["(max-width: 639px)"] = true;
    const scrollTo = vi.fn();
    const restoreY = define("scrollY", 800);
    const restoreTo = define("scrollTo", scrollTo);
    try {
      const { chat, panel } = setup();
      panel.style.transitionDuration = "200ms";
      act(() => chat.open());
      expect(document.body.style.position).toBe("fixed");
      expect(document.body.style.top).toBe("-800px");
      expect(document.body.style.width).toBe("100%");

      act(() => chat.close());
      act(() => {
        fireEvent.transitionEnd(panel);
      });
      expect(document.body.style.position).toBe("");
      expect(document.body.style.top).toBe("");
      expect(document.body.style.width).toBe("");
      expect(scrollTo).toHaveBeenCalledWith(0, 800);
    } finally {
      restoreTo();
      restoreY();
    }
  });

  it("does not pin the page on desktop", () => {
    const { chat } = setup();
    act(() => chat.open());
    expect(document.body.style.position).toBe("");
  });

  it("sizes the panel from the visual viewport while open on a coarse pointer", () => {
    media["(max-width: 639px)"] = true;
    media["(pointer: coarse)"] = true;
    const viewport = Object.assign(new EventTarget(), { height: 500, offsetTop: 120 });
    const restoreViewport = define("visualViewport", viewport);
    try {
      const { chat, panel } = setup();
      act(() => chat.open());
      expect(panel.style.getPropertyValue("--widgo-vv-height")).toBe("500px");
      expect(panel.style.getPropertyValue("--widgo-vv-top")).toBe("120px");

      viewport.height = 300;
      viewport.offsetTop = 500;
      act(() => {
        viewport.dispatchEvent(new Event("resize"));
        viewport.dispatchEvent(new Event("scroll"));
      });
      expect(panel.style.getPropertyValue("--widgo-vv-height")).toBe("300px");
      expect(panel.style.getPropertyValue("--widgo-vv-top")).toBe("500px");

      act(() => chat.close());
      expect(panel.style.getPropertyValue("--widgo-vv-height")).toBe("");
      expect(panel.style.getPropertyValue("--widgo-vv-top")).toBe("");
    } finally {
      restoreViewport();
    }
  });

  it("leaves the panel alone on a fine pointer or without visualViewport", () => {
    media["(max-width: 639px)"] = true;
    const viewport = Object.assign(new EventTarget(), { height: 500, offsetTop: 0 });
    const restoreViewport = define("visualViewport", viewport);
    try {
      const { chat, panel } = setup();
      act(() => chat.open());
      expect(panel.style.getPropertyValue("--widgo-vv-height")).toBe("");

      media["(pointer: coarse)"] = true;
      const restoreMissing = define("visualViewport", undefined);
      try {
        act(() => chat.close());
        act(() => chat.open());
        expect(panel.style.getPropertyValue("--widgo-vv-height")).toBe("");
      } finally {
        restoreMissing();
      }
    } finally {
      restoreViewport();
    }
  });
});

describe("Keyboard", () => {
  it("Esc with focus inside the panel closes it and returns focus to the launcher", async () => {
    const { chat, input } = setup();
    fireEvent.click(launcher());
    await waitFor(() => expect(document.activeElement).toBe(input));
    esc(input);
    expect(chat.getState().open).toBe(false);
    expect(document.activeElement).toBe(launcher());
  });

  it("Esc with focus on a host-page button outside the widget leaves it open", () => {
    const { chat } = setup();
    act(() => chat.open());
    const host = screen.getByRole("button", { name: "host page" });
    host.focus();
    esc(host);
    expect(chat.getState().open).toBe(true);
  });

  it("does not move focus to the launcher when focus was outside the panel on close", () => {
    const { chat } = setup();
    act(() => chat.open());
    const host = screen.getByRole("button", { name: "host page" });
    host.focus();
    act(() => chat.close());
    expect(document.activeElement).toBe(host);
  });

  it("when expanded, the first Esc collapses and the second closes", () => {
    const { chat, input, root } = setup();
    act(() => chat.open());
    act(() => chat.expand(true));
    esc(input);
    expect(chat.getState()).toMatchObject({ open: true, expanded: false });
    expect(root.hasAttribute("data-expanded")).toBe(false);
    esc(input);
    expect(chat.getState().open).toBe(false);
  });
});

describe("Header controls", () => {
  it("Expand toggles data-expanded and switches its label", () => {
    const { chat, root } = setup();
    act(() => chat.open());
    const expand = screen.getByRole("button", { name: "Expand chat" });
    expect(expand.hasAttribute("data-widgo-expand")).toBe(true);
    expect(expand.hasAttribute("aria-pressed")).toBe(false);
    fireEvent.click(expand);
    expect(root.hasAttribute("data-expanded")).toBe(true);
    expect(expand.getAttribute("aria-label")).toBe("Collapse chat");
    fireEvent.click(expand);
    expect(root.hasAttribute("data-expanded")).toBe(false);
    expect(expand.getAttribute("aria-label")).toBe("Expand chat");
  });

  it("Close closes the chat and returns focus to the launcher", () => {
    const { chat, panel } = setup();
    fireEvent.click(launcher());
    const close = panel.querySelector<HTMLButtonElement>("[data-widgo-close]");
    expect(close?.getAttribute("aria-label")).toBe("Close chat");
    close?.focus();
    fireEvent.click(close as HTMLButtonElement);
    expect(chat.getState().open).toBe(false);
    expect(document.activeElement).toBe(launcher());
  });

  it("Close with asChild merges onto the child; Header is a div", () => {
    const chat = createChat({ adapter: idle });
    chat.open();
    render(
      <Root chat={chat}>
        <Panel>
          <Header data-testid="header">
            <Close asChild>
              <a href="#done">Done</a>
            </Close>
          </Header>
        </Panel>
      </Root>,
    );
    expect(screen.getByTestId("header").tagName).toBe("DIV");
    expect(screen.getByTestId("header").hasAttribute("data-widgo-header")).toBe(true);
    const link = screen.getByText("Done");
    expect(link.tagName).toBe("A");
    expect(link.hasAttribute("data-widgo-close")).toBe(true);
    fireEvent.click(link);
    expect(chat.getState().open).toBe(false);
  });
});
