import { describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import type { ChatAdapter, Message } from "../../src/core/types";

const adapter: ChatAdapter = {
  // biome-ignore lint/correctness/useYield: the feedback tests never stream
  async *send() {
    return;
  },
};

const make = (initialMessages: Message[]) => createChat({ adapter, initialMessages });

const reply = (id: string): Message => ({
  id,
  role: "assistant",
  content: id,
  status: "done",
  createdAt: 0,
});

describe("rate", () => {
  it("sets and clears a message's feedback without touching the others", () => {
    const chat = make([reply("a"), reply("b")]);
    chat.rate("b", "up");
    expect(chat.getState().messages.map((m) => m.feedback)).toEqual([undefined, "up"]);
    chat.rate("b", "down");
    expect(chat.getState().messages[1]?.feedback).toBe("down");
    chat.rate("b", null);
    expect(chat.getState().messages[1]?.feedback).toBeUndefined();
    expect(chat.getState().messages[0]?.feedback).toBeUndefined();
  });

  it("notifies once per real change and not at all for a no-op", () => {
    const chat = make([reply("a")]);
    const listener = vi.fn();
    chat.subscribe(listener);
    chat.rate("a", "up");
    expect(listener).toHaveBeenCalledTimes(1);
    chat.rate("a", "up");
    expect(listener).toHaveBeenCalledTimes(1);
    chat.rate("missing", "up");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(chat.getState().messages[0]?.feedback).toBe("up");
  });

  it("rates a message pushed through the store", async () => {
    const chat = make([]);
    chat.push({ role: "assistant", content: "hi" });
    const id = chat.getState().messages[0]?.id as string;
    chat.rate(id, "down");
    expect(chat.getState().messages[0]?.feedback).toBe("down");
  });
});
