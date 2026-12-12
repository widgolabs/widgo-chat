import { describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import { createId } from "../../src/core/id";
import type { ChatAdapter, Message } from "../../src/core/types";

const adapter: ChatAdapter = {
  // biome-ignore lint/correctness/useYield: never streams in state tests
  async *send() {
    return;
  },
};
const make = (initialMessages?: Message[]) => createChat({ adapter, initialMessages });

describe("chat state", () => {
  it("starts closed and idle with no messages", () => {
    expect(make().getState()).toEqual({
      open: false,
      expanded: false,
      status: "idle",
      messages: [],
    });
  });

  it("holds initialMessages", () => {
    const m: Message = { id: "1", role: "assistant", content: "yo", status: "done", createdAt: 1 };
    expect(make([m]).getState().messages).toEqual([m]);
  });

  it("open/close/toggle flip open and notify once per real change", () => {
    const chat = make();
    const l = vi.fn();
    chat.subscribe(l);
    chat.open();
    chat.open();
    expect(chat.getState().open).toBe(true);
    expect(l).toHaveBeenCalledTimes(1);
    chat.close();
    chat.close();
    expect(chat.getState().open).toBe(false);
    expect(l).toHaveBeenCalledTimes(2);
    chat.toggle();
    expect(chat.getState().open).toBe(true);
    chat.toggle();
    expect(chat.getState().open).toBe(false);
    expect(l).toHaveBeenCalledTimes(4);
  });

  it("close also collapses expanded", () => {
    const chat = make();
    chat.open();
    chat.expand(true);
    chat.close();
    expect(chat.getState()).toMatchObject({ open: false, expanded: false });
  });

  it("toggle closing also collapses expanded", () => {
    const chat = make();
    chat.open();
    chat.expand(true);
    chat.toggle();
    expect(chat.getState()).toMatchObject({ open: false, expanded: false });
  });

  it("expand() toggles and expand(on) sets", () => {
    const chat = make();
    chat.expand();
    expect(chat.getState().expanded).toBe(true);
    chat.expand();
    expect(chat.getState().expanded).toBe(false);
    chat.expand(true);
    chat.expand(true);
    expect(chat.getState().expanded).toBe(true);
    chat.expand(false);
    expect(chat.getState().expanded).toBe(false);
  });

  it("push appends a done message with id and createdAt", () => {
    const chat = make();
    chat.push({ role: "assistant", content: "hi", data: { a: 1 } });
    const [m] = chat.getState().messages;
    expect(m).toMatchObject({ role: "assistant", content: "hi", status: "done", data: { a: 1 } });
    expect(m?.id).toBeTruthy();
    expect(typeof m?.createdAt).toBe("number");
  });

  it("reset empties messages", () => {
    const chat = make();
    chat.push({ role: "user", content: "a" });
    chat.reset();
    expect(chat.getState().messages).toEqual([]);
  });

  it("getState is reference-stable until a change", () => {
    const chat = make();
    const a = chat.getState();
    expect(chat.getState()).toBe(a);
    chat.open();
    const b = chat.getState();
    expect(b).not.toBe(a);
    chat.open();
    expect(chat.getState()).toBe(b);
  });

  it("subscribe returns an unsubscribe function", () => {
    const chat = make();
    const l = vi.fn();
    const off = chat.subscribe(l);
    chat.open();
    off();
    chat.close();
    expect(l).toHaveBeenCalledTimes(1);
  });

  it("send/stop/retry/dispose are inert until the stream runner exists", () => {
    const chat = make();
    const before = chat.getState();
    chat.send("x");
    chat.stop();
    chat.retry();
    chat.dispose();
    expect(chat.getState()).toBe(before);
  });
});

describe("createId", () => {
  it("returns unique ids", () => {
    expect(createId()).not.toBe(createId());
  });

  it("falls back without crypto.randomUUID", () => {
    vi.stubGlobal("crypto", {});
    try {
      const a = createId();
      expect(a).toMatch(/^[0-9a-z]+-[0-9a-z]+$/);
      expect(createId()).not.toBe(a);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
