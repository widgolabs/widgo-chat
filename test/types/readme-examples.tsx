// Every code sample in README.md, compiled by `pnpm typecheck`. Not run by Vitest.
// When the README changes, change the matching function here; a drifting API fails the build.
import { useState } from "react";
import { fetchSSE } from "../../src/adapters";
import {
  Chat,
  type ChatAdapter,
  type ChatChunk,
  ChatWidget,
  createChat,
  type Message,
} from "../../src/index";
import { Markdown } from "../../src/markdown";

// Quick start
export function QuickStart(): React.JSX.Element {
  return <ChatWidget adapter={fetchSSE("/api/chat")} title="Support" />;
}

// Slots
export function Slots(): React.JSX.Element {
  return (
    <ChatWidget
      adapter={fetchSSE("/api/chat")}
      avatar={({ status }) => <img src="/bot.svg" alt="" data-busy={status !== "idle"} />}
      top={<p>Replies can be wrong.</p>}
      bottom={<a href="/help">Help</a>}
      empty={<p>Ask me anything.</p>}
      suggestions={["Pricing", "Talk to a human"]}
    />
  );
}

// Adapter contract
export const echo: ChatAdapter = {
  async *send(req, { signal }) {
    const last = req.messages.at(-1)?.content ?? "";
    yield { type: "status", label: "Thinking" } satisfies ChatChunk;
    if (signal.aborted) return;
    yield `You said: ${last}`;
  },
};

// Markdown
export function WithMarkdown(): React.JSX.Element {
  return <ChatWidget adapter={fetchSSE("/api/chat")} components={{ Markdown }} />;
}

// Composing with Chat.* primitives
export function Composed(): React.JSX.Element {
  const [chat] = useState(() => createChat({ adapter: fetchSSE("/api/chat") }));
  return (
    <Chat.Root chat={chat}>
      <Chat.Launcher>Chat</Chat.Launcher>
      <Chat.Panel>
        <Chat.Header>
          <Chat.Title>Help</Chat.Title>
          <Chat.Close>Close</Chat.Close>
        </Chat.Header>
        <Chat.Messages empty={<p>Ask me anything.</p>} />
        <Chat.Composer />
      </Chat.Panel>
    </Chat.Root>
  );
}

// Theming
export function Themed(): React.JSX.Element {
  return (
    <ChatWidget adapter={fetchSSE("/api/chat")} className="my-chat" position="start" unstyled />
  );
}

// Recipe: persistence
export function createPersistedChat(adapter: ChatAdapter): ReturnType<typeof createChat> {
  const KEY = "widgo-chat";
  const saved = sessionStorage.getItem(KEY);
  const chat = createChat({
    adapter,
    initialMessages: saved ? (JSON.parse(saved) as Message[]) : [],
  });
  chat.subscribe(() => {
    const done = chat.getState().messages.filter((m) => m.status === "done");
    sessionStorage.setItem(KEY, JSON.stringify(done));
  });
  return chat;
}

export function Persisted(): React.JSX.Element {
  const [chat] = useState(() => createPersistedChat(fetchSSE("/api/chat")));
  return <ChatWidget chat={chat} />;
}

// Recipe: dismissible notice in the top slot
function Notice(): React.JSX.Element | null {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <p>
      Replies are generated and can be wrong.{" "}
      <button type="button" onClick={() => setHidden(true)}>
        Dismiss
      </button>
    </p>
  );
}

export function WithNotice(): React.JSX.Element {
  return <ChatWidget adapter={fetchSSE("/api/chat")} top={<Notice />} />;
}

// Wire format: client options
export const withInit: ChatAdapter = fetchSSE("/api/chat", { credentials: "include" });
export const withMetadata = (): ReturnType<typeof createChat> =>
  createChat({ adapter: withInit, metadata: { page: "pricing" } });

// Wire format: server endpoint
export async function POST(request: Request): Promise<Response> {
  const { messages } = (await request.json()) as { messages: { content: string }[] };
  const encoder = new TextEncoder();
  const send = (c: ReadableStreamDefaultController, chunk: unknown) =>
    c.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
  const body = new ReadableStream({
    start(controller) {
      send(controller, { type: "text", delta: `You said: ${messages.at(-1)?.content}` });
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    },
  });
  return new Response(body, { headers: { "content-type": "text/event-stream" } });
}
