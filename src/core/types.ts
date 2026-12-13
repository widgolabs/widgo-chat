export type Status = "idle" | "submitted" | "thinking" | "streaming" | "error";

export type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: "pending" | "thinking" | "streaming" | "done" | "error" | "aborted";
  label?: string;
  error?: string;
  data?: Record<string, unknown>;
  createdAt: number;
};

export type ChatState = {
  open: boolean;
  expanded: boolean;
  status: Status;
  messages: Message[];
  /** Assistant messages finished while closed; 0 again on open() and reset(). */
  unread: number;
};

export type ChatChunk =
  | { type: "text"; delta: string }
  | { type: "status"; label: string }
  | { type: "data"; key: string; value: unknown }
  | { type: "error"; message: string };

export interface ChatAdapter {
  send(
    req: {
      messages: { role: "user" | "assistant"; content: string }[];
      metadata?: Record<string, unknown>;
    },
    opts: { signal: AbortSignal },
  ): AsyncIterable<ChatChunk | string>;
}

export interface Chat {
  getState(): ChatState;
  subscribe(listener: () => void): () => void;
  open(): void;
  close(): void;
  toggle(): void;
  expand(on?: boolean): void;
  /** Ignored if `text.trim() === ""` or status is neither "idle" nor "error". */
  send(text: string): void;
  push(m: { role: "user" | "assistant"; content: string; data?: Record<string, unknown> }): void;
  stop(): void;
  retry(): void;
  reset(): void;
  /** @internal Aborts any in-flight request; called on unmount by the React layer. */
  dispose(): void;
}

export type CreateChatOptions = {
  adapter: ChatAdapter;
  initialMessages?: Message[];
  metadata?: Record<string, unknown>;
  /** @internal Defers a buffered text flush; defaults to requestAnimationFrame. Tests inject their own. */
  schedule?: (flush: () => void) => void;
};
