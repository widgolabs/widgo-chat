import { describe, expect, it } from "vitest";
import { createChat } from "../../src/core/chat";
import type { ChatAdapter, ChatChunk, Message } from "../../src/core/types";

const immediate = (f: () => void) => f();
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => {
  await tick();
  await tick();
};

function scripted(...chunks: (string | ChatChunk)[]) {
  const adapter: ChatAdapter = {
    async *send() {
      for (const chunk of chunks) yield chunk;
    },
  };
  return createChat({ adapter, schedule: immediate });
}

const last = (chat: ReturnType<typeof createChat>) => chat.getState().messages.at(-1) as Message;

describe("options", () => {
  it("normalises an options chunk and sets Message.options on the streaming reply", async () => {
    const chat = scripted("Pick one", {
      type: "options",
      items: ["Track", { label: "Returns", value: "returns" }],
    });
    chat.send("help");
    await settle();
    expect(last(chat)).toMatchObject({
      role: "assistant",
      status: "done",
      options: [{ label: "Track" }, { label: "Returns", value: "returns" }],
    });
  });

  it("keeps existing options when another data chunk arrives", async () => {
    const chat = scripted({ type: "options", items: ["A"] }, { type: "data", key: "k", value: 1 });
    chat.send("help");
    await settle();
    expect(last(chat).options).toEqual([{ label: "A" }]);
    expect(last(chat).data).toEqual({ k: 1 });
  });

  it("push accepts options and normalises them", () => {
    const chat = scripted();
    chat.push({ role: "assistant", content: "hi", options: ["One", { label: "Two" }] });
    expect(chat.getState().messages[0]?.options).toEqual([{ label: "One" }, { label: "Two" }]);
  });

  it("drops malformed items from an options chunk", async () => {
    const chunk = {
      type: "options",
      items: ["A", { x: 1 }, { label: "B" }, { label: "C", value: 2 }, null, 7],
    } as unknown as ChatChunk;
    const chat = scripted("Pick", chunk);
    chat.send("help");
    await settle();
    expect(last(chat).options).toEqual([{ label: "A" }, { label: "B" }]);
  });
});
