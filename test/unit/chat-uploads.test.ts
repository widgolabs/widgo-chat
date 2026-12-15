import { describe, expect, it } from "vitest";
import { createChat } from "../../src/core/chat";
import type { ChatAdapter, ChatChunk, Message } from "../../src/core/types";

const immediate = (f: () => void) => f();
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => {
  await tick();
  await tick();
};

const file = (name: string) => new File(["x"], name, { type: "image/png" });

function scripted(chunks: (string | ChatChunk | Error)[]) {
  const adapter: ChatAdapter = {
    async *send() {
      for (const chunk of chunks) {
        if (chunk instanceof Error) throw chunk;
        yield chunk;
      }
    },
  };
  return createChat({ adapter, schedule: immediate });
}

const attachments = (chat: ReturnType<typeof createChat>) =>
  chat.getState().messages[0]?.attachments;

describe("attachment upload status", () => {
  it("marks sent files uploading", () => {
    const chat = scripted(["ok"]);
    chat.send("look", [file("a.png"), file("b.png")]);
    expect(attachments(chat)?.map((a) => a.status)).toEqual(["uploading", "uploading"]);
  });

  it("marks them done on the first chunk", async () => {
    const chat = scripted([{ type: "status", label: "Reading" }, "ok"]);
    chat.send("look", [file("a.png")]);
    await settle();
    expect(attachments(chat)?.map((a) => a.status)).toEqual(["done"]);
    expect((chat.getState().messages.at(-1) as Message).status).toBe("done");
  });

  it("marks them done when the stream finishes without a chunk", async () => {
    const chat = scripted([]);
    chat.send("look", [file("a.png")]);
    await settle();
    expect(attachments(chat)?.map((a) => a.status)).toEqual(["done"]);
  });

  it("marks them error when the stream fails before its first chunk", async () => {
    const chat = scripted([new Error("offline")]);
    chat.send("look", [file("a.png")]);
    await settle();
    expect(attachments(chat)?.map((a) => a.status)).toEqual(["error"]);
    expect(chat.getState().status).toBe("error");
  });

  it("keeps the uploaded ones done when the reply fails later", async () => {
    const chat = scripted(["ok", new Error("offline")]);
    chat.send("look", [file("a.png")]);
    await settle();
    expect(attachments(chat)?.map((a) => a.status)).toEqual(["done"]);
  });

  it("marks them done when the request is stopped", async () => {
    let release: () => void = () => {};
    const adapter: ChatAdapter = {
      async *send(_req, { signal }) {
        yield "part";
        await new Promise<void>((resolve) => {
          release = resolve;
          signal.addEventListener("abort", () => resolve());
        });
      },
    };
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("look", [file("a.png")]);
    await settle();
    chat.stop();
    release();
    await settle();
    expect(attachments(chat)?.map((a) => a.status)).toEqual(["done"]);
    expect(chat.getState().messages[0]?.attachments?.[0]?.status).toBe("done");
  });
});
