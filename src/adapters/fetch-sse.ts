import { choicesOf, textsOf } from "../core/chunk";
import type { ChatAdapter, ChatChunk } from "../core/types";
import { readText } from "./read";

// The string field each chunk type must carry; a chunk without it is not trusted as one.
const PAYLOAD = new Map<unknown, string>([
  ["text", "delta"],
  ["status", "label"],
  ["data", "key"],
  ["error", "message"],
]);

/** Largest pending event kept; a longer one is dropped so a broken stream cannot grow forever. */
const MAX_EVENT = 1e6;

/** A chunk when the payload is one; list items are sanitised so a bad backend cannot crash us. */
function toChatChunk(value: unknown): ChatChunk | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const chunk = value as Record<string, unknown>;
  if (chunk.type === "options" || chunk.type === "suggestions") {
    if (!Array.isArray(chunk.items)) return undefined;
    chunk.items = chunk.type === "options" ? choicesOf(chunk.items) : textsOf(chunk.items);
    return chunk as unknown as ChatChunk;
  }
  const field = PAYLOAD.get(chunk.type);
  return field !== undefined && typeof chunk[field] === "string"
    ? (chunk as unknown as ChatChunk)
    : undefined;
}

/** Joins the `data:` lines of one event, or `undefined` when it has none. */
function dataOf(event: string): string | undefined {
  const data: string[] = [];
  for (const line of event.split("\n")) {
    // Comment lines and blank padding carry no payload.
    if (line === "" || line.startsWith(":")) continue;
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    if (field !== "data") continue;
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    data.push(value);
  }
  return data.length === 0 ? undefined : data.join("\n");
}

/** Splits complete events out of the body, holding a CR that may be half of a CRLF. */
async function* events(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  let buffer = "";
  let carry = "";

  const take = (text: string): string[] => {
    let merged = carry + text;
    carry = merged.endsWith("\r") ? "\r" : "";
    if (carry) merged = merged.slice(0, -1);
    // CR-only streams are valid SSE; normalising makes one blank-line rule cover every ending.
    const parts = (buffer + merged).replace(/\r\n?/g, "\n").split("\n\n");
    buffer = parts.pop() ?? "";
    if (buffer.length > MAX_EVENT) buffer = "";
    return parts;
  };

  for await (const text of readText(body)) {
    for (const event of take(text)) yield event;
  }
  // A held CR is this stream's last line ending, so it can complete the event it ended.
  if (carry) for (const event of take("\n")) yield event;
}

/** A chunk when the payload is one; the JSON string or the raw payload otherwise. */
function toChunk(data: string): ChatChunk | string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return data;
  }
  return toChatChunk(parsed) ?? (typeof parsed === "string" ? parsed : data);
}

/** POSTs the request and yields the parsed `text/event-stream` events. */
export function fetchSSE(url: string, init?: RequestInit): ChatAdapter {
  return {
    async *send(req, { signal }) {
      if (signal.aborted) return;
      const headers = new Headers(init?.headers);
      headers.set("content-type", "application/json");

      let response: Response;
      try {
        response = await fetch(url, {
          ...init,
          method: "POST",
          headers,
          body: JSON.stringify(req),
          signal,
        });
      } catch (error) {
        // Our abort ends iteration quietly; anything else is a real failure.
        if (signal.aborted) return;
        throw error;
      }

      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (!response.body) return;

      try {
        for await (const event of events(response.body)) {
          const data = dataOf(event);
          if (data === undefined) continue;
          if (data === "[DONE]") return;
          if (signal.aborted) return;
          yield toChunk(data);
        }
      } catch (error) {
        if (signal.aborted) return;
        throw error;
      }
    },
  };
}
