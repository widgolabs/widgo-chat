import { afterEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import type { ChatAdapter, ChatChunk, Message } from "../../src/core/types";

type Script = (string | ChatChunk | Error)[];

/** Adapter that yields scripted chunks, recording each request and signal. */
function scripted(...scripts: Script[]) {
  const calls: { req: unknown; signal: AbortSignal }[] = [];
  const adapter: ChatAdapter = {
    async *send(req, { signal }) {
      calls.push({ req: structuredClone(req), signal });
      for (const item of scripts[Math.min(calls.length, scripts.length) - 1] ?? []) {
        if (item instanceof Error) throw item;
        yield item;
      }
    },
  };
  return { adapter, calls };
}

/** Adapter that yields one chunk, then waits until the test releases it or the signal aborts. */
function gated(first: ChatChunk | string) {
  const calls: { signal: AbortSignal }[] = [];
  let release: () => void = () => {};
  const adapter: ChatAdapter = {
    async *send(_req, { signal }) {
      calls.push({ signal });
      yield first;
      await new Promise<void>((resolve) => {
        release = resolve;
        signal.addEventListener("abort", () => resolve());
      });
      if (!signal.aborted) yield " late";
    },
  };
  return { adapter, calls, release: () => release() };
}

const immediate = (f: () => void) => f();
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => {
  await tick();
  await tick();
};
const last = (c: ReturnType<typeof createChat>) => c.getState().messages.at(-1) as Message;

describe("send pipeline", () => {
  it("appends a user message and a pending assistant message, status submitted", () => {
    const { adapter } = gated("a");
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("hi");
    const s = chat.getState();
    expect(s.status).toBe("submitted");
    expect(s.messages.map((m) => [m.role, m.content, m.status])).toEqual([
      ["user", "hi", "done"],
      ["assistant", "", "pending"],
    ]);
  });

  it("passes plain messages, metadata and an AbortSignal to the adapter", async () => {
    const { adapter, calls } = scripted(["ok"]);
    const chat = createChat({ adapter, metadata: { room: 1 }, schedule: immediate });
    chat.send("hi");
    await settle();
    expect(calls[0]?.req).toEqual({
      messages: [{ role: "user", content: "hi" }],
      metadata: { room: 1 },
    });
    expect(calls[0]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("status chunk sets thinking with a label", async () => {
    const { adapter } = gated({ type: "status", label: "Searching" });
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("hi");
    await settle();
    expect(chat.getState().status).toBe("thinking");
    expect(last(chat)).toMatchObject({ status: "thinking", label: "Searching" });
  });

  it("first text delta (string or chunk) sets streaming, clears the label and appends", async () => {
    for (const first of ["he", { type: "text", delta: "he" } as const]) {
      const { adapter } = scripted([{ type: "status", label: "Searching" }, first, "llo"]);
      const chat = createChat({ adapter, schedule: immediate });
      const seen: string[] = [];
      chat.subscribe(() => seen.push(`${chat.getState().status}/${last(chat).status}`));
      chat.send("hi");
      await settle();
      expect(seen).toContain("streaming/streaming");
      expect(last(chat).content).toBe("hello");
      expect(last(chat).label).toBeUndefined();
    }
  });

  it("stream end sets the message done and the chat idle", async () => {
    const { adapter } = scripted(["a", "b"]);
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("hi");
    await settle();
    expect(chat.getState().status).toBe("idle");
    expect(last(chat)).toMatchObject({ status: "done", content: "ab" });
  });

  it("data chunk sets message.data[key]", async () => {
    const slots = ["9am", "10am"];
    const { adapter } = scripted([{ type: "data", key: "slots", value: slots }, "x"]);
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("hi");
    await settle();
    expect(last(chat).data?.slots).toBe(slots);
  });

  it("error chunk sets the message and chat to error", async () => {
    const { adapter } = scripted([{ type: "error", message: "boom" }, "ignored"]);
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("hi");
    await settle();
    expect(chat.getState().status).toBe("error");
    expect(last(chat)).toMatchObject({ status: "error", error: "boom", content: "" });
  });

  it("an adapter that throws before its first yield yields the same error state", async () => {
    const { adapter } = scripted([new Error("boom")]);
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("hi");
    await settle();
    expect(chat.getState().status).toBe("error");
    expect(last(chat)).toMatchObject({ status: "error", error: "boom" });
  });

  it("ignores blank text", () => {
    const { adapter, calls } = scripted(["a"]);
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("   ");
    expect(chat.getState().messages).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("ignores send while streaming", async () => {
    const { adapter, calls } = gated("a");
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("one");
    await settle();
    expect(chat.getState().status).toBe("streaming");
    chat.send("two");
    expect(calls).toHaveLength(1);
    expect(chat.getState().messages).toHaveLength(2);
  });

  it("stop() keeps partial text, marks aborted, goes idle and aborts the signal", async () => {
    const { adapter, calls } = gated("part");
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("hi");
    await settle();
    chat.stop();
    expect(calls[0]?.signal.aborted).toBe(true);
    expect(chat.getState().status).toBe("idle");
    expect(last(chat)).toMatchObject({ status: "aborted", content: "part" });
    await settle();
    expect(last(chat)).toMatchObject({ status: "aborted", content: "part" });
  });

  it("stop() keeps text that is still buffered", async () => {
    const queue: (() => void)[] = [];
    const { adapter } = gated("part");
    const chat = createChat({ adapter, schedule: (f) => queue.push(f) });
    chat.send("hi");
    await settle();
    chat.stop();
    expect(last(chat)).toMatchObject({ status: "aborted", content: "part" });
  });

  it("retry() after an error drops the failed message and re-sends the same messages", async () => {
    const { adapter, calls } = scripted([new Error("boom")], ["fine"]);
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("hi");
    await settle();
    chat.retry();
    await settle();
    expect(calls).toHaveLength(2);
    expect(calls[1]?.req).toEqual(calls[0]?.req);
    expect(chat.getState().messages.map((m) => [m.role, m.content, m.status])).toEqual([
      ["user", "hi", "done"],
      ["assistant", "fine", "done"],
    ]);
  });

  it("batches deltas into one notification per flush", async () => {
    const queue: (() => void)[] = [];
    // Hold the stream open after three deltas so only the scheduled flush can commit them.
    const adapter: ChatAdapter = {
      async *send(_req, { signal }) {
        yield "a";
        yield "b";
        yield "c";
        await new Promise<void>((r) => signal.addEventListener("abort", () => r()));
      },
    };
    const chat = createChat({ adapter, schedule: (f) => queue.push(f) });
    chat.send("hi");
    await settle();
    const fn = vi.fn();
    chat.subscribe(fn);
    expect(last(chat).content).toBe("");
    for (const f of queue.splice(0)) f();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(last(chat).content).toBe("abc");
  });

  it("reset() mid-stream aborts and empties messages", async () => {
    const { adapter, calls } = gated("a");
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("hi");
    await settle();
    chat.reset();
    expect(calls[0]?.signal.aborted).toBe(true);
    expect(chat.getState().messages).toEqual([]);
    expect(chat.getState().status).toBe("idle");
    await settle();
    expect(chat.getState().messages).toEqual([]);
  });

  it("dispose() aborts and silences the stream", async () => {
    const { adapter, calls } = gated("a");
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("hi");
    await settle();
    const fn = vi.fn();
    chat.subscribe(fn);
    chat.dispose();
    await settle();
    expect(calls[0]?.signal.aborted).toBe(true);
    expect(fn).not.toHaveBeenCalled();
  });

  it("copies initialMessages so later caller mutation does not leak in", () => {
    const m: Message = { id: "1", role: "assistant", content: "yo", status: "done", createdAt: 1 };
    const input = [m];
    const chat = createChat({ adapter: scripted().adapter, initialMessages: input });
    input.push({ ...m, id: "2" });
    expect(chat.getState().messages).toEqual([m]);
  });
});

/** Adapter that ignores its signal: yields `first`, waits for `go()`, then runs `after`. */
function stubborn(first: string, after: () => Generator<string, void, void>) {
  let go: () => void = () => {};
  const gate = new Promise<void>((r) => {
    go = r;
  });
  const adapter: ChatAdapter = {
    async *send() {
      yield first;
      await gate;
      yield* after();
    },
  };
  return { adapter, go: () => go() };
}

describe("send pipeline races", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("adapter-internal AbortError (our signal not aborted) is a real error", async () => {
    const adapter: ChatAdapter = {
      // biome-ignore lint/correctness/useYield: throws before yielding
      async *send() {
        throw new DOMException("x", "AbortError");
      },
    };
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("hi");
    await settle();
    expect(chat.getState().status).toBe("error");
    expect(last(chat).status).toBe("error");
  });

  it("a subscriber that disposes during a flush stops all further updates", async () => {
    const { adapter } = scripted(["a", { type: "status", label: "L" }, "b"]);
    const chat = createChat({ adapter, schedule: immediate });
    let disposed = false;
    chat.subscribe(() => {
      if (last(chat)?.status === "streaming" && !disposed) {
        disposed = true;
        chat.dispose();
      }
    });
    chat.send("hi");
    await settle();
    expect(last(chat)).toMatchObject({ status: "streaming", content: "a" });
    expect(last(chat).label).toBeUndefined();
  });

  it("a subscriber that disposes on submit prevents the request", async () => {
    const { adapter, calls } = scripted(["a"]);
    const chat = createChat({ adapter, schedule: immediate });
    chat.subscribe(() => chat.dispose());
    chat.send("hi");
    await settle();
    expect(calls).toHaveLength(0);
    expect(last(chat).status).toBe("pending");
  });

  it("stop() with buffered text notifies once and keeps the buffer", async () => {
    const queue: (() => void)[] = [];
    const { adapter } = gated("part");
    const chat = createChat({ adapter, schedule: (f) => queue.push(f) });
    chat.send("hi");
    await settle();
    const fn = vi.fn();
    chat.subscribe(fn);
    chat.stop();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(last(chat)).toMatchObject({ status: "aborted", content: "part" });
  });

  it("an abort listener that re-enters the store sees the run already ended", async () => {
    for (const how of ["stop", "dispose"] as const) {
      let chat = null as unknown as ReturnType<typeof createChat>;
      const adapter: ChatAdapter = {
        async *send(_req, { signal }) {
          // Abort listeners run synchronously inside controller.abort().
          signal.addEventListener("abort", () => chat.stop());
          yield "part";
          await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve()));
        },
      };
      chat = createChat({ adapter, schedule: immediate });
      chat.send("hi");
      await settle();
      const fn = vi.fn();
      chat.subscribe(fn);
      chat[how]();
      expect(fn, how).toHaveBeenCalledTimes(how === "stop" ? 1 : 0);
      expect(last(chat).status, how).toBe(how === "stop" ? "aborted" : "streaming");
    }
  });

  it("stream end with buffered text notifies once", async () => {
    const queue: (() => void)[] = [];
    const chat = createChat({
      adapter: scripted(["a", "b"]).adapter,
      schedule: (f) => queue.push(f),
    });
    chat.send("hi");
    const fn = vi.fn();
    chat.subscribe(fn);
    await settle();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(last(chat)).toMatchObject({ status: "done", content: "ab" });
    expect(chat.getState().status).toBe("idle");
  });

  it("a thrown error with buffered text notifies once and keeps the text", async () => {
    const queue: (() => void)[] = [];
    const chat = createChat({
      adapter: scripted(["a", new Error("boom")]).adapter,
      schedule: (f) => queue.push(f),
    });
    chat.send("hi");
    const fn = vi.fn();
    chat.subscribe(fn);
    await settle();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(last(chat)).toMatchObject({ status: "error", error: "boom", content: "a" });
  });

  it("error clears a stale label", async () => {
    const { adapter } = scripted([
      { type: "status", label: "Searching" },
      { type: "error", message: "boom" },
    ]);
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("hi");
    await settle();
    expect(last(chat).status).toBe("error");
    expect(last(chat).label).toBeUndefined();
  });

  for (const how of ["stop", "reset", "dispose"] as const) {
    it(`late chunks after ${how}() never touch state`, async () => {
      const s = stubborn("pre", function* () {
        yield "late";
      });
      const chat = createChat({ adapter: s.adapter, schedule: immediate });
      chat.send("hi");
      await settle();
      chat[how]();
      const after = chat.getState();
      const fn = vi.fn();
      chat.subscribe(fn);
      s.go();
      await settle();
      expect(fn).not.toHaveBeenCalled();
      expect(chat.getState()).toBe(after);
      if (how === "stop") expect(last(chat)).toMatchObject({ status: "aborted", content: "pre" });
    });

    it(`draining the schedule queue after ${how}() changes nothing`, async () => {
      const queue: (() => void)[] = [];
      const { adapter } = gated("part");
      const chat = createChat({ adapter, schedule: (f) => queue.push(f) });
      chat.send("hi");
      await settle();
      chat[how]();
      const after = chat.getState();
      for (const f of queue.splice(0)) f();
      expect(chat.getState()).toBe(after);
    });
  }

  it("an adapter throwing after stop() stays aborted, not error", async () => {
    // biome-ignore lint/correctness/useYield: throws after the abort
    const s = stubborn("pre", function* () {
      throw new Error("late boom");
    });
    const chat = createChat({ adapter: s.adapter, schedule: immediate });
    chat.send("hi");
    await settle();
    chat.stop();
    s.go();
    await settle();
    expect(chat.getState().status).toBe("idle");
    expect(last(chat)).toMatchObject({ status: "aborted", content: "pre" });
  });

  it("run 1's late chunks never touch run 2", async () => {
    const first = stubborn("one", function* () {
      yield "LATE";
    });
    const second = scripted(["two"]);
    let n = 0;
    const adapter: ChatAdapter = {
      send: (req, opts) => (n++ === 0 ? first.adapter : second.adapter).send(req, opts),
    };
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("one");
    await settle();
    chat.stop();
    chat.send("two");
    first.go();
    await settle();
    expect(chat.getState().messages.map((m) => [m.role, m.content, m.status])).toEqual([
      ["user", "one", "done"],
      ["assistant", "one", "aborted"],
      ["user", "two", "done"],
      ["assistant", "two", "done"],
    ]);
  });

  it("send is allowed again after an error", async () => {
    const { adapter, calls } = scripted([new Error("boom")], ["ok"]);
    const chat = createChat({ adapter, schedule: immediate });
    chat.send("one");
    await settle();
    expect(chat.getState().status).toBe("error");
    chat.send("two");
    await settle();
    expect(calls).toHaveLength(2);
    expect(chat.getState().status).toBe("idle");
  });

  it("default schedule uses requestAnimationFrame when present", async () => {
    const raf = vi.fn((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });
    vi.stubGlobal("requestAnimationFrame", raf);
    const chat = createChat({ adapter: gated("a").adapter });
    chat.send("hi");
    await settle();
    expect(raf).toHaveBeenCalled();
    expect(last(chat).content).toBe("a");
  });

  it("default schedule falls back to setTimeout without requestAnimationFrame", async () => {
    vi.stubGlobal("requestAnimationFrame", undefined);
    const chat = createChat({ adapter: gated("a").adapter });
    chat.send("hi");
    await settle();
    expect(last(chat).content).toBe("a");
  });
});
