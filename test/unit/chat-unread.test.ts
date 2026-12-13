import { describe, expect, it } from "vitest";
import { createChat } from "../../src/core/chat";
import type { ChatAdapter, ChatChunk } from "../../src/core/types";

const immediate = (f: () => void) => f();
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => {
  await tick();
  await tick();
};

function scripted(script: (string | ChatChunk | Error)[]): ChatAdapter {
  return {
    async *send() {
      for (const item of script) {
        if (item instanceof Error) throw item;
        yield item;
      }
    },
  };
}

const make = (script: (string | ChatChunk | Error)[] = ["ok"]) =>
  createChat({ adapter: scripted(script), schedule: immediate });

describe("unread", () => {
  it("counts assistant pushes while closed", () => {
    const chat = make();
    chat.push({ role: "assistant", content: "hello" });
    chat.push({ role: "assistant", content: "again" });
    expect(chat.getState().unread).toBe(2);
  });

  it("ignores user pushes", () => {
    const chat = make();
    chat.push({ role: "user", content: "me" });
    expect(chat.getState().unread).toBe(0);
  });

  it("ignores assistant pushes while open", () => {
    const chat = make();
    chat.open();
    chat.push({ role: "assistant", content: "seen" });
    expect(chat.getState().unread).toBe(0);
  });

  it("counts a streamed reply that finishes while closed", async () => {
    const chat = make(["a", "b"]);
    chat.open();
    chat.send("hi");
    chat.close();
    await settle();
    expect(chat.getState().messages.at(-1)?.status).toBe("done");
    expect(chat.getState().unread).toBe(1);
  });

  it("does not count a reply that finishes while open", async () => {
    const chat = make(["a"]);
    chat.open();
    chat.send("hi");
    await settle();
    expect(chat.getState().unread).toBe(0);
  });

  it("does not count errors or aborted replies", async () => {
    const failing = make([new Error("boom")]);
    failing.send("hi");
    await settle();
    expect(failing.getState().messages.at(-1)?.status).toBe("error");
    expect(failing.getState().unread).toBe(0);

    const chunkError = make([{ type: "error", message: "nope" }]);
    chunkError.send("hi");
    await settle();
    expect(chunkError.getState().unread).toBe(0);

    const stopped = createChat({
      adapter: {
        async *send(_req, { signal }) {
          yield "partial";
          await new Promise<void>((r) => signal.addEventListener("abort", () => r()));
        },
      },
      schedule: immediate,
    });
    stopped.send("hi");
    await settle();
    stopped.stop();
    expect(stopped.getState().messages.at(-1)?.status).toBe("aborted");
    expect(stopped.getState().unread).toBe(0);
  });

  it("resets on open and on toggle-to-open", () => {
    const chat = make();
    chat.push({ role: "assistant", content: "x" });
    chat.open();
    expect(chat.getState().unread).toBe(0);
    chat.close();
    chat.push({ role: "assistant", content: "y" });
    expect(chat.getState().unread).toBe(1);
    chat.toggle();
    expect(chat.getState()).toMatchObject({ open: true, unread: 0 });
  });

  it("reset() sets it to 0", () => {
    const chat = make();
    chat.push({ role: "assistant", content: "x" });
    chat.reset();
    expect(chat.getState().unread).toBe(0);
  });

  it("starts at 0 even with done initial messages", () => {
    const chat = createChat({
      adapter: scripted([]),
      initialMessages: [{ id: "a", role: "assistant", content: "x", status: "done", createdAt: 0 }],
    });
    expect(chat.getState().unread).toBe(0);
  });

  it("notifies once per push, carrying the new count in the same commit", () => {
    const chat = make();
    const seen: number[] = [];
    chat.subscribe(() => seen.push(chat.getState().unread));
    chat.push({ role: "assistant", content: "x" });
    expect(seen).toEqual([1]);
  });

  it("does not count a message with no visible text", async () => {
    const chat = make([]);
    chat.push({ role: "assistant", content: "  \n " });
    expect(chat.getState().unread).toBe(0);
    chat.send("hi");
    await settle();
    expect(chat.getState().messages.at(-1)?.status).toBe("done");
    expect(chat.getState().unread).toBe(0);
  });

  it("counts a retried reply that finishes while closed", async () => {
    let fail = true;
    const chat = createChat({
      adapter: {
        async *send() {
          if (fail) throw new Error("boom");
          yield "ok";
        },
      },
      schedule: immediate,
    });
    chat.send("hi");
    await settle();
    expect(chat.getState().unread).toBe(0);
    fail = false;
    chat.retry();
    await settle();
    expect(chat.getState().unread).toBe(1);
  });
});
