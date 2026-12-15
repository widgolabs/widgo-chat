import { describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import type { Message } from "../../src/core/types";
import { controlled } from "../helpers/controlled-adapter";

const message = (id: string, role: "user" | "assistant" = "user", content = id): Message => ({
  id,
  role,
  content,
  status: "done",
  createdAt: 0,
});

describe("chat.load", () => {
  it("replaces the messages, goes idle and clears unread in one commit", () => {
    const chat = createChat({
      adapter: controlled().adapter,
      initialMessages: [message("old")],
    });
    // A reply that arrives while closed counts as unread.
    chat.push({ role: "assistant", content: "hello" });
    expect(chat.getState().unread).toBe(1);

    const listener = vi.fn();
    chat.subscribe(listener);
    const loaded = [message("a"), message("b", "assistant", "hi")];
    chat.load(loaded);

    expect(chat.getState()).toEqual({
      open: false,
      expanded: false,
      status: "idle",
      messages: loaded,
      unread: 0,
    });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("aborts an in-flight run, so its late chunks never touch the loaded messages", async () => {
    const ctl = controlled();
    const chat = createChat({ adapter: ctl.adapter, schedule: (flush) => flush() });
    chat.send("mine");
    expect(chat.getState().status).toBe("submitted");

    chat.load([message("a")]);
    expect(chat.getState().status).toBe("idle");

    ctl.emit("late");
    ctl.end();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(chat.getState().messages).toEqual([message("a")]);
    expect(chat.getState().status).toBe("idle");
  });
});
