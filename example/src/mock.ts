import type { ChatAdapter, ChatChunk } from "@widgo/react";

const delay = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });

const REPLY =
  "**City Hospital** visiting hours are 9am to 8pm every day. " +
  "See the [visitor guide](https://example.com/visit) for details.";

/** A fake backend: a status label, a short pause, then the reply word by word. "fail" throws. */
export const mockAdapter: ChatAdapter = {
  async *send(req, { signal }): AsyncGenerator<ChatChunk> {
    const last = req.messages.at(-1)?.content.trim();
    yield { type: "status", label: "Searching schedules…" };
    await delay(300, signal);
    if (last === "fail") throw new Error("The assistant is unavailable.");
    for (const word of REPLY.split(" ")) {
      yield { type: "text", delta: `${word} ` };
      await delay(40, signal);
    }
  },
};
