import type { ChatAdapter, ChatChunk } from "./types";

export type ChatRequest = Parameters<ChatAdapter["send"]>[0];

/**
 * Drives one adapter call, normalising strings to text chunks.
 * Our own abort ends it quietly; any other failure propagates to the caller.
 */
export async function runStream(
  adapter: ChatAdapter,
  req: ChatRequest,
  signal: AbortSignal,
  onChunk: (chunk: ChatChunk) => void,
): Promise<void> {
  try {
    for await (const chunk of adapter.send(req, { signal })) {
      if (signal.aborted) return;
      onChunk(typeof chunk === "string" ? { type: "text", delta: chunk } : chunk);
    }
  } catch (e) {
    // Only our own abort is quiet; an AbortError from inside the adapter (say, its own timeout) is a failure.
    if (signal.aborted) return;
    throw e;
  }
}
