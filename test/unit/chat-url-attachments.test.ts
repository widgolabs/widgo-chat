import { describe, expect, it } from "vitest";
import { createChat } from "../../src/core/chat";
import type { Attachment, ChatAdapter, Message } from "../../src/core/types";

function scripted() {
  const calls: { req: unknown }[] = [];
  const adapter: ChatAdapter = {
    async *send(req) {
      calls.push({ req: structuredClone(req) });
      yield "ok";
    },
  };
  return { adapter, calls };
}

const settle = async () => {
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
};

const user = (c: ReturnType<typeof createChat>) =>
  c.getState().messages.find((m) => m.role === "user") as Message;

const gif: Attachment = {
  id: "g1",
  name: "GIF",
  type: "image/gif",
  size: 0,
  url: "https://example.com/a.gif",
};

describe("send with ready-made attachments", () => {
  it("accepts an attachment with a URL and marks it done straight away", async () => {
    const { adapter, calls } = scripted();
    const chat = createChat({ adapter, schedule: (f) => f() });
    chat.send("", [gif]);
    expect(user(chat).attachments).toEqual([{ ...gif, status: "done" }]);
    expect(chat.getState().status).toBe("submitted");
    await settle();
    expect(calls[0]?.req).toEqual({
      messages: [{ role: "user", content: "", attachments: [{ ...gif, status: "done" }] }],
    });
  });

  it("never sends a ready-made attachment as a raw file", async () => {
    const { adapter, calls } = scripted();
    const chat = createChat({ adapter, schedule: (f) => f() });
    chat.send("look", [gif]);
    await settle();
    expect(calls[0]?.req).not.toHaveProperty("files");
  });

  it("keeps files and attachments apart in a mixed send", async () => {
    const { adapter, calls } = scripted();
    const chat = createChat({ adapter, schedule: (f) => f() });
    const file = new File(["xx"], "photo.png", { type: "image/png" });
    chat.send("both", [file, gif]);
    const attachments = user(chat).attachments ?? [];
    expect(attachments).toHaveLength(2);
    expect(attachments[0]).toMatchObject({ name: "photo.png", status: "uploading" });
    expect(attachments[1]).toEqual({ ...gif, status: "done" });
    await settle();
    const req = calls[0]?.req as { files?: File[]; messages: { attachments?: Attachment[] }[] };
    expect(req.files).toHaveLength(1);
    expect(req.files?.[0]?.name).toBe("photo.png");
    expect(req.messages[0]?.attachments?.[1]?.status).toBe("done");
  });

  it("keeps a supplied attachment status", () => {
    const { adapter } = scripted();
    const chat = createChat({ adapter, schedule: (f) => f() });
    chat.send("", [{ ...gif, status: "error" }]);
    expect(user(chat).attachments?.[0]?.status).toBe("error");
  });

  it("still ignores an empty send with no files", () => {
    const { adapter } = scripted();
    const chat = createChat({ adapter, schedule: (f) => f() });
    chat.send("   ", []);
    expect(chat.getState().messages).toHaveLength(0);
    expect(chat.getState().status).toBe("idle");
  });
});
