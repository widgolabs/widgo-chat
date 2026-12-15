import type { ChatAdapter, ChatChunk } from "../core/types";
import { readText } from "./read";

// The string field each chunk type must carry; a chunk without it is not trusted as one.
const PAYLOAD = new Map<unknown, string>([
  ["text", "delta"],
  ["status", "label"],
  ["data", "key"],
  ["error", "message"],
]);

function isChatChunk(value: unknown): value is ChatChunk {
  if (typeof value !== "object" || value === null) return false;
  const chunk = value as Record<string, unknown>;
  // Options and suggestions carry an array rather than the single string field of the others.
  if (chunk.type === "options" || chunk.type === "suggestions") return Array.isArray(chunk.items);
  const field = PAYLOAD.get(chunk.type);
  return field !== undefined && typeof chunk[field] === "string";
}

/** Joins the `data:` lines of one event, or `undefined` when it has none. */
function dataOf(event: string): string | undefined {
  const lines = event.split("\n");
  const data: string[] = [];
  for (const line of lines) {
    const text = line.endsWith("\r") ? line.slice(0, -1) : line;
    // Comment lines and blank padding carry no payload.
    if (text === "" || text.startsWith(":")) continue;
    const colon = text.indexOf(":");
    const field = colon === -1 ? text : text.slice(0, colon);
    if (field !== "data") continue;
    let value = colon === -1 ? "" : text.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    data.push(value);
  }
  return data.length === 0 ? undefined : data.join("\n");
}

/** A chunk when the payload is one; the JSON string or the raw payload otherwise. */
function toChunk(data: string): ChatChunk | string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return data;
  }
  if (isChatChunk(parsed)) return parsed;
  return typeof parsed === "string" ? parsed : data;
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

      // Events end at a blank line; anything after the last blank line is a
      // partial event and waits for the next chunk (or is dropped at the end).
      let buffer = "";
      try {
        for await (const text of readText(response.body)) {
          buffer += text;
          const events = buffer.split(/\r?\n\r?\n/);
          buffer = events.pop() ?? "";
          for (const event of events) {
            const data = dataOf(event);
            if (data === undefined) continue;
            if (data === "[DONE]") return;
            if (signal.aborted) return;
            yield toChunk(data);
          }
        }
      } catch (error) {
        if (signal.aborted) return;
        throw error;
      }
    },
  };
}
