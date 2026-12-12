import type { ChatAdapter } from "../core/types";
import { readText } from "./read";

/** POSTs the request and yields the plain-text response body as deltas. */
export function fetchText(url: string, init?: RequestInit): ChatAdapter {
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
        for await (const text of readText(response.body)) {
          if (signal.aborted) return;
          yield text;
        }
      } catch (error) {
        if (signal.aborted) return;
        throw error;
      }
    },
  };
}
