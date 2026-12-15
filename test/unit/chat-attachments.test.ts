import { describe, expect, it } from "vitest";
import { createChat } from "../../src/core/chat";
import type { ChatAdapter, Message } from "../../src/core/types";

const immediate = (f: () => void) => f();
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => {
  await tick();
  await tick();
};

const file = (name: string, type = "image/png", body = "x") => new File([body], name, { type });

function scripted() {
  const calls: unknown[] = [];
  const adapter: ChatAdapter = {
    async *send(req) {
      calls.push(structuredClone(req));
      yield "ok";
    },
  };
  return { adapter, calls };
}

const last = (c: ReturnType<typeof createChat>) => c.getState().messages.at(-1) as Message;

describe("send with files", () => {
  it("stores attachment metadata on the user message", () => {
    const { adapter } = scripted();
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("look", [file("one.png"), file("two.png")]);
    const user = chat.getState().messages[0] as Message;
    expect(user.attachments?.map(({ name, type, size }) => ({ name, type, size }))).toEqual([
      { name: "one.png", type: "image/png", size: 1 },
      { name: "two.png", type: "image/png", size: 1 },
    ]);
    for (const a of user.attachments ?? []) expect(a.id).toBeTruthy();
  });

  it("passes attachments on request messages and the files of the latest message", async () => {
    const { adapter, calls } = scripted();
    const chat = createChat({ adapter, schedule: immediate });
    const files = [file("one.png")];
    chat.send("look", files);
    await settle();
    expect(calls[0]).toMatchObject({
      messages: [
        {
          role: "user",
          content: "look",
          attachments: [{ name: "one.png", type: "image/png", size: 1 }],
        },
      ],
      files: [files[0]],
    });
  });

  it("allows sending with empty text when files are present", async () => {
    const { adapter, calls } = scripted();
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("", [file("one.png")]);
    await settle();
    expect(chat.getState().messages).toHaveLength(2);
    expect(chat.getState().messages[0]).toMatchObject({ role: "user", content: "" });
    expect(calls[0]).toMatchObject({ files: [{ name: "one.png" }] });
  });

  it("still ignores empty text without files", () => {
    const { adapter, calls } = scripted();
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("   ");
    expect(chat.getState().messages).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("sends only the latest message's files", async () => {
    const { adapter, calls } = scripted();
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("one", [file("one.png")]);
    await settle();
    chat.send("two", [file("two.png")]);
    await settle();
    const second = calls[1] as { files: File[]; messages: unknown[] };
    expect(second.files.map((f) => f.name)).toEqual(["two.png"]);
    expect(second.messages).toHaveLength(3);
    expect(last(chat).content).toBe("ok");
  });

  it("reset() clears attachment-bearing messages", async () => {
    const { adapter } = scripted();
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("look", [file("one.png")]);
    chat.reset();
    expect(chat.getState().messages).toEqual([]);
  });
});
