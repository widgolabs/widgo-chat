import { createId } from "./id";
import { runStream } from "./run";
import type { Chat, ChatChunk, ChatState, CreateChatOptions, Message } from "./types";

type Run = {
  controller: AbortController;
  assistantId: string;
  /** Text deltas waiting for the next flush. */
  buffer: string;
  scheduled: boolean;
};

const defaultSchedule = (flush: () => void): void => {
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => flush());
  else setTimeout(flush, 0);
};

export function createChat(options: CreateChatOptions): Chat {
  const schedule = options.schedule ?? defaultSchedule;
  let state: ChatState = {
    open: false,
    expanded: false,
    status: "idle",
    messages: options.initialMessages ? [...options.initialMessages] : [],
  };
  const listeners = new Set<() => void>();
  // The only run whose output may touch state. Stop, reset, dispose and a finished
  // run clear it, which silences anything that is still in flight.
  let current: Run | null = null;

  // State is replaced, never mutated, so useSyncExternalStore sees a new reference per change.
  const set = (patch: Partial<ChatState>): void => {
    const changed = (Object.keys(patch) as (keyof ChatState)[]).some((k) => patch[k] !== state[k]);
    if (!changed) return;
    state = { ...state, ...patch };
    for (const l of [...listeners]) l();
  };

  const patchMessage = (
    id: string,
    patch: (m: Message) => Partial<Message>,
    chat?: Partial<ChatState>,
  ): void => {
    set({
      ...chat,
      messages: state.messages.map((m) => (m.id === id ? { ...m, ...patch(m) } : m)),
    });
  };

  const abortCurrent = (): void => {
    current?.controller.abort();
    current = null;
  };

  // Commits buffered text as one state change.
  const flush = (run: Run): void => {
    if (run !== current || run.buffer === "") return;
    const text = run.buffer;
    run.buffer = "";
    patchMessage(
      run.assistantId,
      (m) => ({ content: m.content + text, status: "streaming", label: undefined }),
      { status: "streaming" },
    );
  };

  const onChunk = (run: Run, chunk: ChatChunk): void => {
    if (run !== current) return;
    if (chunk.type === "text") {
      if (chunk.delta === "") return;
      run.buffer += chunk.delta;
      if (!run.scheduled) {
        run.scheduled = true;
        schedule(() => {
          run.scheduled = false;
          flush(run);
        });
      }
      return;
    }
    flush(run);
    if (chunk.type === "status") {
      patchMessage(run.assistantId, () => ({ status: "thinking", label: chunk.label }), {
        status: "thinking",
      });
    } else if (chunk.type === "data") {
      patchMessage(run.assistantId, (m) => ({ data: { ...m.data, [chunk.key]: chunk.value } }));
    } else {
      fail(run, chunk.message);
    }
  };

  const fail = (run: Run, message: string): void => {
    abortCurrent();
    patchMessage(run.assistantId, () => ({ status: "error", error: message }), {
      status: "error",
    });
  };

  const start = (history: Message[]): void => {
    const assistant: Message = {
      id: createId(),
      role: "assistant",
      content: "",
      status: "pending",
      createdAt: Date.now(),
    };
    const run: Run = {
      controller: new AbortController(),
      assistantId: assistant.id,
      buffer: "",
      scheduled: false,
    };
    current = run;
    set({ status: "submitted", messages: [...history, assistant] });

    const req = {
      messages: history
        .filter((m) => m.content !== "")
        .map(({ role, content }) => ({ role, content })),
      metadata: options.metadata,
    };
    runStream(options.adapter, req, run.controller.signal, (c) => onChunk(run, c)).then(
      () => {
        if (run !== current) return;
        flush(run);
        current = null;
        patchMessage(run.assistantId, () => ({ status: "done", label: undefined }), {
          status: "idle",
        });
      },
      (e: unknown) => {
        if (run !== current) return;
        flush(run);
        fail(run, e instanceof Error ? e.message : String(e));
      },
    );
  };

  const canStart = (): boolean => state.status === "idle" || state.status === "error";

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    open: () => set({ open: true }),
    close: () => set({ open: false, expanded: false }),
    toggle: () => (state.open ? set({ open: false, expanded: false }) : set({ open: true })),
    expand: (on) => set({ expanded: on ?? !state.expanded }),
    push(m) {
      set({
        messages: [
          ...state.messages,
          { ...m, id: createId(), status: "done", createdAt: Date.now() },
        ],
      });
    },
    reset() {
      abortCurrent();
      set({ messages: [], status: "idle" });
    },
    send(text) {
      if (text.trim() === "" || !canStart()) return;
      const user: Message = {
        id: createId(),
        role: "user",
        content: text,
        status: "done",
        createdAt: Date.now(),
      };
      start([...state.messages, user]);
    },
    stop() {
      const run = current;
      if (!run) return;
      flush(run);
      abortCurrent();
      patchMessage(run.assistantId, () => ({ status: "aborted", label: undefined }), {
        status: "idle",
      });
    },
    retry() {
      if (!canStart()) return;
      const last = state.messages.at(-1);
      if (last?.role !== "assistant") return;
      const history = state.messages.slice(0, -1);
      if (history.at(-1)?.role !== "user") return;
      start(history);
    },
    dispose: abortCurrent,
  };
}
