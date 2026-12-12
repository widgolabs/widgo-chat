import type { ChatAdapter, ChatChunk } from "./types";

export type ChatRequest = Parameters<ChatAdapter["send"]>[0];

/**
 * Drives one adapter call, normalising strings to text chunks.
 * Aborts end it quietly; any other failure propagates to the caller.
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
    if (signal.aborted || (e instanceof Error && e.name === "AbortError")) return;
    throw e;
  }
}
