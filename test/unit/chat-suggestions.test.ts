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

describe("suggestions", () => {
  it("sets Message.suggestions on the streaming reply", async () => {
    const chat = scripted("Nine to eight.", {
      type: "suggestions",
      items: ["Is parking free?", "Can children visit?"],
    });
    chat.send("visiting hours?");
    await settle();
    expect(last(chat)).toMatchObject({
      role: "assistant",
      status: "done",
      suggestions: ["Is parking free?", "Can children visit?"],
    });
  });

  it("keeps the suggestions when later chunks arrive", async () => {
    const chat = scripted(
      { type: "suggestions", items: ["A"] },
      { type: "data", key: "k", value: 1 },
    );
    chat.send("help");
    await settle();
    expect(last(chat).suggestions).toEqual(["A"]);
    expect(last(chat).data).toEqual({ k: 1 });
  });

  it("push accepts suggestions", () => {
    const chat = scripted();
    chat.push({ role: "assistant", content: "hi", suggestions: ["One", "Two"] });
    expect(chat.getState().messages[0]?.suggestions).toEqual(["One", "Two"]);
  });

  it("drops malformed items from a suggestions chunk", async () => {
    const chunk = {
      type: "suggestions",
      items: ["ok", { x: 1 }, 3, null, ["nested"]],
    } as unknown as ChatChunk;
    const chat = scripted("Nine to eight.", chunk);
    chat.send("visiting hours?");
    await settle();
    expect(last(chat).suggestions).toEqual(["ok"]);
  });
});
