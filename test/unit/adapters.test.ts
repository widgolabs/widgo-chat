import type { Mock } from "vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchSSE } from "../../src/adapters/fetch-sse";
import { fetchText } from "../../src/adapters/fetch-text";
import { readText } from "../../src/adapters/read";
import type { ChatAdapter, ChatChunk } from "../../src/core/types";

const encoder = new TextEncoder();

const request = {
  messages: [{ role: "user" as const, content: "hi" }],
  metadata: { room: 7 },
};

type FetchMock = Mock<(url: string, init?: RequestInit) => Promise<Response>>;

function bodyOf(chunks: (string | Uint8Array)[]): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(typeof chunk === "string" ? encoder.encode(chunk) : chunk);
      }
      controller.close();
    },
  });
}

function stubFetch(body: ReadableStream<Uint8Array> | null, init: ResponseInit = {}): FetchMock {
  const mock: FetchMock = vi.fn((_url, _init) => Promise.resolve(new Response(body, init)));
  vi.stubGlobal("fetch", mock);
  return mock;
}

function signalOf(): AbortSignal {
  return new AbortController().signal;
}

/** A body that emits `first`, then rejects with AbortError once the signal aborts. */
function abortingBody(controller: AbortController, first: string): ReadableStream<Uint8Array> {
  const bytes = encoder.encode(first);
  return new ReadableStream<Uint8Array>({
    start(stream) {
      stream.enqueue(bytes);
    },
    pull() {
      return new Promise<void>((_resolve, reject) => {
        controller.signal.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        );
      });
    },
  });
}

async function collect(
  adapter: ChatAdapter,
  signal: AbortSignal = signalOf(),
): Promise<(ChatChunk | string)[]> {
  const chunks: (ChatChunk | string)[] = [];
  for await (const chunk of adapter.send(request, { signal })) chunks.push(chunk);
  return chunks;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("readText", () => {
  it("decodes multi-byte characters split across chunks", async () => {
    const bytes = encoder.encode("नमस्ते 👋");
    const texts: string[] = [];
    for await (const text of readText(bodyOf([bytes.slice(0, 1), bytes.slice(1)]))) {
      texts.push(text);
    }
    expect(texts.join("")).toBe("नमस्ते 👋");
  });

  it("skips empty decodes and flushes a dangling character at the end", async () => {
    const texts: string[] = [];
    for await (const text of readText(bodyOf([new Uint8Array(0), new Uint8Array([0x61, 0xe2])]))) {
      texts.push(text);
    }
    expect(texts.join("")).toBe("a\uFFFD");
  });
});

describe("fetchText", () => {
  it("yields the body in order with a POST, JSON headers and a merged init", async () => {
    const fetchMock = stubFetch(bodyOf(["he", "llo"]));
    const signal = signalOf();

    const chunks = await collect(fetchText("/chat", { headers: { "x-token": "secret" } }), signal);

    expect(chunks).toEqual(["he", "llo"]);
    const init = fetchMock.mock.calls[0]?.[1];
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/chat");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify(request));
    expect(init?.signal).toBe(signal);
    const headers = new Headers(init?.headers);
    expect(headers.get("content-type")).toBe("application/json");
    expect(headers.get("x-token")).toBe("secret");
  });

  it("decodes bytes split mid-character", async () => {
    const bytes = encoder.encode("नमस्ते 👋");
    stubFetch(bodyOf([bytes.slice(0, 1), bytes.slice(1)]));
    expect((await collect(fetchText("/chat"))).join("")).toBe("नमस्ते 👋");
  });

  it("throws for a non-2xx response", async () => {
    stubFetch(bodyOf([]), { status: 500 });
    await expect(collect(fetchText("/chat"))).rejects.toThrow(new Error("HTTP 500"));
  });

  it("yields nothing when the response has no body", async () => {
    stubFetch(null);
    expect(await collect(fetchText("/chat"))).toEqual([]);
  });

  it("propagates a network failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("offline"))),
    );
    await expect(collect(fetchText("/chat"))).rejects.toThrow("offline");
  });

  it("propagates a body error", async () => {
    stubFetch(
      new ReadableStream<Uint8Array>({
        pull(controller) {
          controller.error(new Error("broken body"));
        },
      }),
    );
    await expect(collect(fetchText("/chat"))).rejects.toThrow("broken body");
  });

  it("stops iteration on abort without an unhandled rejection", async () => {
    stubFetch(bodyOf(["a", "b", "c"]));
    const controller = new AbortController();
    const iterator = fetchText("/chat")
      .send(request, { signal: controller.signal })
      [Symbol.asyncIterator]();

    expect(await iterator.next()).toEqual({ value: "a", done: false });
    controller.abort();
    await expect(iterator.next()).resolves.toEqual({ value: undefined, done: true });
  });

  it("starts no fetch when the signal is already aborted", async () => {
    const fetchMock = stubFetch(bodyOf(["a"]));
    const controller = new AbortController();
    controller.abort();
    expect(await collect(fetchText("/chat"), controller.signal)).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stays quiet when the abort rejects the fetch", async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => {
        controller.abort();
        return Promise.reject(new DOMException("aborted", "AbortError"));
      }),
    );
    expect(await collect(fetchText("/chat"), controller.signal)).toEqual([]);
  });

  it("stays quiet when the abort errors the body", async () => {
    const controller = new AbortController();
    stubFetch(abortingBody(controller, "a"));
    const iterator = fetchText("/chat")
      .send(request, { signal: controller.signal })
      [Symbol.asyncIterator]();

    expect(await iterator.next()).toEqual({ value: "a", done: false });
    controller.abort();
    await expect(iterator.next()).resolves.toEqual({ value: undefined, done: true });
  });
});

describe("fetchSSE", () => {
  it("parses chunks, JSON strings, plain text, multi-line data and ignores comments", async () => {
    stubFetch(
      bodyOf([
        ": ping\n\n",
        'data: {"type":"status","label":"x"}\n\n',
        'data: "hi"\n\n',
        "data: plain\n\n",
        "data: one\ndata: two\n\n",
      ]),
    );

    expect(await collect(fetchSSE("/sse"))).toEqual([
      { type: "status", label: "x" },
      "hi",
      "plain",
      "one\ntwo",
    ]);
  });

  it("parses an event split across chunks", async () => {
    stubFetch(bodyOf(['data: {"type":"te', 'xt","delta":"a"}\n\n']));
    expect(await collect(fetchSSE("/sse"))).toEqual([{ type: "text", delta: "a" }]);
  });

  it("passes an options chunk through and treats a malformed one as text", async () => {
    const good = '{"type":"options","items":["A",{"label":"B"}]}';
    const bad = '{"type":"options","items":null}';
    stubFetch(bodyOf([good, bad].map((d) => `data: ${d}\n\n`)));
    expect(await collect(fetchSSE("/sse"))).toEqual([
      { type: "options", items: ["A", { label: "B" }] },
      bad,
    ]);
  });

  it("drops malformed options items instead of passing them on", async () => {
    stubFetch(
      bodyOf([
        'data: {"type":"options","items":["A",{"label":"B"},{"x":1},{"label":2},null,7]}\n\n',
        'data: {"type":"options","items":[{"label":"C","value":2},{"label":"D","value":"d"}]}\n\n',
      ]),
    );
    expect(await collect(fetchSSE("/sse"))).toEqual([
      { type: "options", items: ["A", { label: "B" }] },
      { type: "options", items: [{ label: "D", value: "d" }] },
    ]);
  });

  it("passes a suggestions chunk through and treats a malformed one as text", async () => {
    const good = '{"type":"suggestions","items":["Is parking free?","Can children visit?"]}';
    const bad = '{"type":"suggestions","items":null}';
    stubFetch(bodyOf([good, bad].map((d) => `data: ${d}\n\n`)));
    expect(await collect(fetchSSE("/sse"))).toEqual([
      { type: "suggestions", items: ["Is parking free?", "Can children visit?"] },
      bad,
    ]);
  });

  it("drops malformed suggestions items instead of passing them on", async () => {
    stubFetch(bodyOf(['data: {"type":"suggestions","items":["ok",{"x":1},3,null,["n"]]}\n\n']));
    expect(await collect(fetchSSE("/sse"))).toEqual([{ type: "suggestions", items: ["ok"] }]);
  });

  it("supports CRLF line endings", async () => {
    stubFetch(bodyOf(["data: hi\r\n\r\n"]));
    expect(await collect(fetchSSE("/sse"))).toEqual(["hi"]);
  });

  it("supports CR-only line endings", async () => {
    stubFetch(bodyOf(['data: {"type":"text","delta":"hi"}\r\rdata: two\r\r']));
    expect(await collect(fetchSSE("/sse"))).toEqual([{ type: "text", delta: "hi" }, "two"]);
  });

  it("keeps an event together when a CRLF pair is split across chunks", async () => {
    stubFetch(bodyOf(["data: one\r", "\ndata: two\r\n\r\n"]));
    expect(await collect(fetchSSE("/sse"))).toEqual(["one\ntwo"]);
  });

  it("drops an oversized pending event and keeps parsing", async () => {
    // 1 MiB of data with no terminating blank line, then a well-formed event.
    stubFetch(bodyOf(["data: ", "x".repeat(1 << 20), "\n\ndata: ok\n\n"]));
    expect(await collect(fetchSSE("/sse"))).toEqual(["ok"]);
  });

  it("ends at [DONE] and ignores what follows", async () => {
    stubFetch(bodyOf(["data: one\n\ndata: [DONE]\n\ndata: two\n\n"]));
    expect(await collect(fetchSSE("/sse"))).toEqual(["one"]);
  });

  it("yields non-chunk JSON and unrecognised JSON as raw text", async () => {
    stubFetch(bodyOf(['data: {"a":1}\n\ndata: 42\n\n']));
    expect(await collect(fetchSSE("/sse"))).toEqual(['{"a":1}', "42"]);
  });

  it("yields a chunk whose payload field is not a string as raw text", async () => {
    const bad = [
      '{"type":"text","delta":1}',
      '{"type":"text"}',
      '{"type":"status","label":null}',
      '{"type":"data","key":2,"value":1}',
      '{"type":"error","message":{}}',
    ];
    const good = '{"type":"data","key":"k","value":{"n":1}}';
    stubFetch(bodyOf([...bad, good].map((d) => `data: ${d}\n\n`)));
    expect(await collect(fetchSSE("/sse"))).toEqual([
      ...bad,
      { type: "data", key: "k", value: { n: 1 } },
    ]);
  });

  it("drops an event with no terminating blank line", async () => {
    stubFetch(bodyOf(["data: one\n\ndata: unfinished"]));
    expect(await collect(fetchSSE("/sse"))).toEqual(["one"]);
  });

  it("handles data fields with no space, no colon and a null payload", async () => {
    stubFetch(bodyOf(["data\n\ndata:x\n\ndata: null\n\n"]));
    expect(await collect(fetchSSE("/sse"))).toEqual(["", "x", "null"]);
  });

  it("yields nothing when the response has no body", async () => {
    stubFetch(null);
    expect(await collect(fetchSSE("/sse"))).toEqual([]);
  });

  it("propagates a network failure and a body error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("offline"))),
    );
    await expect(collect(fetchSSE("/sse"))).rejects.toThrow("offline");

    stubFetch(
      new ReadableStream<Uint8Array>({
        pull(controller) {
          controller.error(new Error("broken body"));
        },
      }),
    );
    await expect(collect(fetchSSE("/sse"))).rejects.toThrow("broken body");
  });

  it("starts no fetch when the signal is already aborted", async () => {
    const fetchMock = stubFetch(bodyOf(["data: hi\n\n"]));
    const controller = new AbortController();
    controller.abort();
    expect(await collect(fetchSSE("/sse"), controller.signal)).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stays quiet when the abort rejects the fetch", async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => {
        controller.abort();
        return Promise.reject(new DOMException("aborted", "AbortError"));
      }),
    );
    expect(await collect(fetchSSE("/sse"), controller.signal)).toEqual([]);
  });

  it("stays quiet when the abort errors the body", async () => {
    const controller = new AbortController();
    stubFetch(abortingBody(controller, "data: one\n\n"));
    const iterator = fetchSSE("/sse")
      .send(request, { signal: controller.signal })
      [Symbol.asyncIterator]();

    expect(await iterator.next()).toEqual({ value: "one", done: false });
    controller.abort();
    await expect(iterator.next()).resolves.toEqual({ value: undefined, done: true });
  });

  it("throws for a non-2xx response", async () => {
    stubFetch(bodyOf([]), { status: 500 });
    await expect(collect(fetchSSE("/sse"))).rejects.toThrow(new Error("HTTP 500"));
  });

  it("stops iteration on abort without an unhandled rejection", async () => {
    stubFetch(bodyOf(["data: one\n\ndata: two\n\n"]));
    const controller = new AbortController();
    const iterator = fetchSSE("/sse")
      .send(request, { signal: controller.signal })
      [Symbol.asyncIterator]();

    expect(await iterator.next()).toEqual({ value: "one", done: false });
    controller.abort();
    await expect(iterator.next()).resolves.toEqual({ value: undefined, done: true });
  });
});
