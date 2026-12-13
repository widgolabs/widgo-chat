# @widgo/react

A tiny, backend-agnostic chat widget for React.

```sh
npm i @widgo/react
```

## Quick start

```tsx
import { ChatWidget } from "@widgo/react";
import { fetchSSE } from "@widgo/react/adapters";
import "@widgo/react/styles.css";

export function App() {
  return <ChatWidget adapter={fetchSSE("/api/chat")} title="Support" />;
}
```

`fetchSSE` POSTs `{ messages, metadata }` as JSON to your endpoint and reads
the `text/event-stream` response. `fetchText` does the same for a plain-text
stream.

## Slots

The library ships no domain features. Slots are positions you fill.

| Prop          | Where it renders                                           |
| ------------- | ---------------------------------------------------------- |
| `avatar`      | In the header. A node, or `({ status }) => node`.          |
| `top`         | Between the header and the messages.                       |
| `bottom`      | Between the messages and the composer.                     |
| `empty`       | In place of the messages while the chat has none.          |
| `suggestions` | `string[]`. Buttons shown while empty; a click sends them. |

```tsx
<ChatWidget
  adapter={adapter}
  avatar={({ status }) => <img src="/bot.svg" alt="" data-busy={status !== "idle"} />}
  top={<p>Replies can be wrong.</p>}
  bottom={<a href="/help">Help</a>}
  empty={<p>Ask me anything.</p>}
  suggestions={["Pricing", "Talk to a human"]}
/>;
```

Other props: `title`, `labels` (`open`, `close`, `expand`, `collapse`, `send`,
`stop`, `placeholder`, `retry`), `components`, `position` (`"end"` or
`"start"`), `theme` (`"light"` or `"dark"`), `unstyled`, `className`. Pass
`chat` instead of `adapter` to own the store yourself. `chat` and `adapter`
are read once, at mount; to switch to another, remount the widget with a new
`key`.

## Adapters

An adapter turns a request into a stream:

```ts
interface ChatAdapter {
  send(
    req: {
      messages: { role: "user" | "assistant"; content: string }[];
      metadata?: Record<string, unknown>;
    },
    opts: { signal: AbortSignal },
  ): AsyncIterable<ChatChunk | string>;
}

type ChatChunk =
  | { type: "text"; delta: string } // append to the reply
  | { type: "status"; label: string } // "Searching..." while thinking
  | { type: "data"; key: string; value: unknown } // stored on message.data
  | { type: "error"; message: string }; // fail the message
```

A bare string is a text delta. Write your own:

```ts
const echo: ChatAdapter = {
  async *send(req, { signal }) {
    const last = req.messages.at(-1)?.content ?? "";
    yield { type: "status", label: "Thinking" };
    if (signal.aborted) return;
    yield `You said: ${last}`;
  },
};
```

Never put API keys in the browser. Point the adapter at your own endpoint and
call the model provider from there.

### Wire format

`fetchSSE(url, init?)` and `fetchText(url, init?)` take a `RequestInit`, for
headers or `credentials: "include"` (auth cookies are fine; API keys are not).
They POST `Content-Type: application/json` with
`{ messages: { role, content }[], metadata? }`. `metadata` comes from
`createChat({ adapter, metadata })`. A non-2xx response becomes an error on
the message, with a Retry button. The adapters always set `method`, `body`,
`signal` and the `content-type` header themselves, overriding those fields of
your `init`.

For `fetchSSE`, each event's `data:` is a JSON chunk
(`{"type":"text","delta":"Hi"}`, or `status`, `data`, `error`), a JSON string,
or raw text, which counts as a text delta. `data: [DONE]` ends the stream.
Every event must end with a blank line: a final event without one is dropped,
as `EventSource` does.
`fetchText` treats the whole body as text deltas.

A minimal endpoint, as a fetch handler:

```ts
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
```

## Markdown

Replies render as plain text. Opt in to Markdown, which costs about 1 KB:

```tsx
import { Markdown } from "@widgo/react/markdown";

<ChatWidget adapter={adapter} components={{ Markdown }} />;
```

It supports paragraphs, `**bold**`, `*italic*`, `` `code` ``, fenced code
blocks, lists and links. It never parses HTML, only `https`, `http`, `mailto`
and `tel` links are kept, and unfinished markup is closed while a reply
streams. Nested inline markup (bold inside a link, say) is not supported and
shows as literal text.

A link's label can differ from where it goes: `[your bank](https://evil.example)`
renders as "your bank". A model can be steered by prompt injection into
writing such links, so treat links in replies with the same caution as links
in email.

## Compose your own

`ChatWidget` is built from `Chat.*` parts. Use them for a different layout:

```tsx
import { Chat, createChat } from "@widgo/react";

const chat = createChat({ adapter });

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
</Chat.Root>;
```

To render replies as Markdown, pass it to the root:
`<Chat.Root chat={chat} markdown={Markdown}>`.

Parts: `Root`, `Launcher`, `Panel`, `Header`, `Title`, `Close`, `Expand`,
`Messages`, `Message`, `Composer`, `Popups`. The store has `open`, `close`, `toggle`,
`expand`, `send`, `push`, `stop`, `retry`, `reset`, `getState` and
`subscribe`, and `useChat(chat, selector)` reads it from React.

## Unread badge and message popups

When an assistant message finishes while the panel is closed, the launcher
shows an unread badge and a popup previews the message above it. This
covers a reply that finishes after the visitor closed the panel, and a
proactive greeting you push yourself:

```tsx
const chat = createChat({ adapter });

export function Support() {
  // Greet a visitor who has been on the page for 20 seconds.
  useEffect(() => {
    const timer = setTimeout(
      () => chat.push({ role: "assistant", content: "Hi! Need help finding a ward?" }),
      20_000,
    );
    return () => clearTimeout(timer);
  }, []);
  return <ChatWidget chat={chat} />;
}
```

A greeting pushed before the widget mounts still gets its popup when it
appears.

- `chat.getState().unread` counts those messages. Opening the chat and
  `reset()` set it back to 0. The root carries `data-unread="<count>"` while
  it is above 0, and the launcher's name becomes "Open chat, 2 unread"
  (the `unread` label; put `{open}` in it to place the `open` label
  yourself). A message with no visible text does not count.
- The badge shows the count, or `9+`.
- The preview is plain text (Markdown syntax removed), clamped to 2 lines.
  At most 2 popups show, newest nearest the launcher. Clicking one opens the
  chat; its × (or Esc) dismisses it. Each hides itself after 8 seconds; the
  timer pauses while you hover or focus the popups, and while the tab is
  hidden. Opening the chat clears them.
- Turn popups off with `<ChatWidget popups={false} />`. The badge stays.
- With the parts, render `<Chat.Popups />` inside `Chat.Root`. A custom
  launcher with `asChild` draws its own badge from
  `useChat(chat, (s) => s.unread)`.

## Theming

Set tokens on the root element: give `ChatWidget` a `className` and define
them on that class, or target `[data-widgo-root]`. The defaults are declared
on `:where([data-widgo-root])`, with zero specificity, so your rule wins
whatever order the stylesheets load in. Tokens set on an ancestor do not
reach the widget, because the root's own defaults take precedence over
inherited values.

```css
.support-chat {
  --widgo-accent: #0b5;
  --widgo-accent-fg: #000;
}
```

| Token                  | Default                          |
| ---------------------- | -------------------------------- |
| `--widgo-accent`       | `light-dark(#18181b, #f4f4f5)`   |
| `--widgo-accent-fg`    | `light-dark(#fff, #18181b)`      |
| `--widgo-bg`           | `light-dark(#fff, #18181b)`      |
| `--widgo-fg`           | `light-dark(#18181b, #f4f4f5)`   |
| `--widgo-muted`        | `light-dark(#63636b, #a1a1aa)`   |
| `--widgo-border`       | `light-dark(#e4e4e7, #2f2f35)`   |
| `--widgo-surface`      | `light-dark(#f4f4f5, #26262b)`   |
| `--widgo-launcher`     | accent in light, `#27272a` dark  |
| `--widgo-launcher-fg`  | accent-fg in light, `#fafafa`    |
| `--widgo-shadow`       | a soft layered shadow            |
| `--widgo-radius`       | `20px`                           |
| `--widgo-font`         | `"Inter", system-ui, ...`        |
| `--widgo-width`        | `380px`                          |
| `--widgo-height`       | `min(640px, 100dvh - 32px)`      |
| `--widgo-offset`       | `20px`                           |
| `--widgo-z`            | `2147483000`                     |
| `--widgo-ease`         | `cubic-bezier(0.32, 0.72, 0, 1)` |
| `--widgo-composer-max` | `160px`                          |

`--widgo-accent-fg` is the text and icon colour on the accent. Change it
together with `--widgo-accent`, or the contrast may fall short. The accent
fills the launcher, the badge, the send button and your own messages.
`--widgo-surface` is the tinted layer under assistant messages, the
composer field and the header. `--widgo-launcher` and `--widgo-launcher-fg`
colour the launcher (and, inverted, its badge); in dark mode they default
to a dark disc so the launcher stays visible on a light page. Inter is
used when your page provides it. `--widgo-shadow` lifts the panel
and the popups.

The colour scheme follows the OS. To force one, pass `theme="light"` or
`theme="dark"` to `ChatWidget`, or render `Chat.Root` with
`data-theme="light"` or `data-theme="dark"`.

Every part has a `data-widgo-<part>` attribute, for example
`[data-widgo-launcher]` and `[data-widgo-message]`. The root also carries
`data-state` (`open` or `closed`), `data-status`, `data-expanded`,
`data-fullscreen`, `data-position` and `data-unread`, and each message
carries `data-role` and `data-status`. The badge is `[data-widgo-badge]`,
the launcher's two icons are `[data-widgo-icon="open"]` and
`[data-widgo-icon="close"]`, the expand button's is
`[data-widgo-icon="expand"]` or `"collapse"`. While a reply is thinking,
`[data-widgo-thinking]` holds `[data-widgo-orb]` and either
`[data-widgo-typing]` or `[data-widgo-ticker]` > `[data-widgo-label]`; an
outgoing label carries `data-leaving` for 300ms. Popups are `[data-widgo-popups]` >
`[data-widgo-popup]` (with `data-state`), holding `[data-widgo-preview]`
and `[data-widgo-dismiss]`.

`className` goes on the root. For full control, pass `unstyled`: the visual
rules switch off and only layout and behaviour remain.

## Recipes

### Persist the conversation

Nothing is stored by default. To keep the chat for the browser session, seed
the store and save finished messages. Messages can contain personal or health
information, so decide whether you want them on the device at all.

```tsx
"use client";
import { useEffect, useState } from "react";
import { type Chat, ChatWidget, createChat, type Message } from "@widgo/react";
import { fetchSSE } from "@widgo/react/adapters";

const KEY = "widgo-chat";

function load(): Message[] {
  try {
    const saved = sessionStorage.getItem(KEY);
    return saved ? (JSON.parse(saved) as Message[]) : [];
  } catch {
    return []; // Storage is blocked, or the saved value is corrupt.
  }
}

export function PersistedChat() {
  // Created after mount: sessionStorage does not exist during server rendering.
  const [chat, setChat] = useState<Chat | null>(null);
  useEffect(() => {
    const next = createChat({ adapter: fetchSSE("/api/chat"), initialMessages: load() });
    let last = "";
    const unsubscribe = next.subscribe(() => {
      const done = next.getState().messages.filter((m) => m.status === "done");
      // Streaming deltas leave this unchanged, so only finished messages cause a write.
      const key = `${done.length}:${done.at(-1)?.id}`;
      if (key === last) return;
      last = key;
      try {
        sessionStorage.setItem(KEY, JSON.stringify(done));
      } catch {
        // Quota exceeded or storage blocked: keep chatting without saving.
      }
    });
    setChat(next);
    return unsubscribe;
  }, []);
  return chat ? <ChatWidget chat={chat} /> : null;
}
```

The widget appears once the component has mounted on the client, so the
server-rendered HTML never depends on what is in storage.

### A dismissible notice

Any content can go in a slot. This one is a notice in `top`:

```tsx
function Notice() {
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

<ChatWidget adapter={adapter} top={<Notice />} />;
```

## Accessibility

- The launcher is a button with `aria-expanded` and `aria-controls`. The
  panel is a `<dialog>` labelled by its title.
- Focus moves to the composer on open (not on touch devices, so the keyboard
  doesn't cover the panel) and returns to the launcher on close.
- Esc closes the panel when focus is inside it. When expanded, the first Esc
  collapses it. Enter sends, Shift+Enter adds a newline.
- Below 640px the panel opens as a fullscreen modal: focus is contained and
  the page behind it is inert.
- A polite live region announces each assistant reply once it is complete, so
  screen readers don't read every streamed word. With Markdown on, the reply
  is announced as rendered text, not raw syntax. A failed reply announces its
  error. Thinking labels are announced at most once every 1.5 seconds.
- The unread count is part of the launcher's name. Each popup is announced
  once through its own polite live region, is reachable with Tab, and Esc
  dismisses the focused one (focus returns to the launcher).
- With `prefers-reduced-motion: reduce`, only opacity animates. Borders and
  focus rings stay visible in forced-colors mode.

## Browser support

Safari 17.5 or newer (for `light-dark()`), and current versions of Chrome,
Edge and Firefox. The widget uses `<dialog>`, `:has()` and `light-dark()`.
React 18.2 or newer is required.

## Size

Gzipped, measured by `pnpm size`:

| Entry                     | Size    | Budget |
| ------------------------- | ------- | ------ |
| `@widgo/react`            | 7.11 KB | 12 KB  |
| `@widgo/react/adapters`   | 833 B   | 1 KB   |
| `@widgo/react/markdown`   | 1.03 KB | 2.5 KB |
| `@widgo/react/styles.css` | 4.6 KB  | 5 KB   |

No runtime dependencies. `react` and `react-dom` are peers.

## License

MIT
