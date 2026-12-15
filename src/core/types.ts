export type Status = "idle" | "submitted" | "thinking" | "streaming" | "error";

export type AttachmentStatus = "uploading" | "done" | "error";

/** A file sent with a message. `url` is a preview the host (or the React layer) supplies. */
export type Attachment = {
  id: string;
  name: string;
  type: string;
  size: number;
  url?: string;
  /** Upload progress while the reply is in flight; absent for files the host supplied. */
  status?: AttachmentStatus;
};

/** One choice offered inside a reply. `value` is sent instead of `label` when present. */
export type ChatOption = { label: string; value?: string };

export type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: "pending" | "thinking" | "streaming" | "done" | "error" | "aborted";
  label?: string;
  error?: string;
  data?: Record<string, unknown>;
  attachments?: Attachment[];
  /** The reader's verdict on a finished reply. */
  feedback?: "up" | "down";
  /** Choices a reply offers; only the newest reply's are actionable. */
  options?: ChatOption[];
  /** Suggested follow-up questions for this reply; only the newest settled reply's show. */
  suggestions?: string[];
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
  | { type: "options"; items: (string | ChatOption)[] }
  | { type: "suggestions"; items: string[] }
  | { type: "data"; key: string; value: unknown }
  | { type: "error"; message: string };

export interface ChatAdapter {
  send(
    req: {
      messages: { role: "user" | "assistant"; content: string; attachments?: Attachment[] }[];
      /** Raw files of the latest user message, when the composer collected them. */
      files?: File[];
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
  /**
   * Ignored if `text.trim() === ""` with no files, or status is neither "idle" nor "error".
   * An `Attachment` is already-ready media (a GIF, say): it is not uploaded and keeps its status.
   */
  send(text: string, files?: (File | Attachment)[]): void;
  push(m: {
    role: "user" | "assistant";
    content: string;
    data?: Record<string, unknown>;
    options?: (string | ChatOption)[];
    suggestions?: string[];
  }): void;
  /** Sets or clears (with `null`) the reader's verdict on a message. */
  rate(id: string, value: "up" | "down" | null): void;
  stop(): void;
  retry(): void;
  reset(): void;
  /** Replaces the conversation wholesale, aborting any run; used to restore a stored chat. */
  load(messages: Message[]): void;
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
