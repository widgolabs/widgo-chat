import type { ChatAdapter, ChatChunk } from "@widgo/react";

// ?slow stretches every pause, so a screenshot can catch the thinking and streaming states.
const SCALE = new URLSearchParams(globalThis.location?.search).has("slow") ? 25 : 1;

const delay = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms * SCALE);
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

// "md" asks for a reply that uses more of the Markdown subset.
const RICH =
  "Here is how to **reach the pharmacy**:\n\n" +
  "1. Enter through the *main lobby*.\n2. Take lift `B` to level 2.\n" +
  "3. Follow the green signs.\n\nOpen 8am to 10pm. Call [the desk](tel:+15550100) with questions.";

/** A fake backend: a moment of thinking, two status labels, then the reply word by word.
 * "fail" throws. */
export const mockAdapter: ChatAdapter = {
  async *send(req, { signal }): AsyncGenerator<ChatChunk> {
    const last = req.messages.at(-1)?.content.trim();
    await delay(250, signal);
    yield { type: "status", label: "Searching schedules…" };
    await delay(300, signal);
    if (last === "fail") throw new Error("The assistant is unavailable.");
    yield { type: "status", label: "Reading results…" };
    await delay(300, signal);
    const reply = last === "md" ? RICH : REPLY;
    for (const word of reply.split(" ")) {
      yield { type: "text", delta: `${word} ` };
      await delay(40, signal);
    }
  },
};
