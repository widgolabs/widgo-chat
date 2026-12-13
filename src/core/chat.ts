import { createId } from "./id";
import { runStream } from "./run";
import type { Chat, ChatChunk, ChatState, CreateChatOptions, Message, Status } from "./types";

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
    unread: 0,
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

  // An assistant message reaching "done" while closed is unread; folded into the same commit.
  // One with no visible text has nothing to read, so it neither counts nor pops up.
  const unread = (content: string): Partial<ChatState> =>
    state.open || content.trim() === "" ? {} : { unread: state.unread + 1 };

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

  // `current` is cleared before aborting: abort listeners run synchronously and must see the run over.
  const abortCurrent = (): void => {
    const run = current;
    current = null;
    run?.controller.abort();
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

  // Ends a run with a single commit that also carries any buffered text, so subscribers never
  // see a spurious "streaming" state first. Clearing `current` first silences everything later.
  const finish = (run: Run, patch: Partial<Message>, status: Status, abort: boolean): void => {
    if (run !== current) return;
    const text = run.buffer;
    run.buffer = "";
    current = null;
    if (abort) run.controller.abort();
    const content = (state.messages.find((m) => m.id === run.assistantId)?.content ?? "") + text;
    patchMessage(
      run.assistantId,
      () => ({ ...patch, content, label: undefined }),
      patch.status === "done" ? { status, ...unread(content) } : { status },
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
    if (chunk.type === "error") {
      finish(run, { status: "error", error: chunk.message }, "error", true);
      return;
    }
    flush(run);
    // A subscriber may have stopped, reset or disposed during that notification.
    if (run !== current) return;
    if (chunk.type === "status") {
      patchMessage(run.assistantId, () => ({ status: "thinking", label: chunk.label }), {
        status: "thinking",
      });
    } else {
      patchMessage(run.assistantId, (m) => ({ data: { ...m.data, [chunk.key]: chunk.value } }));
    }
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
    // A subscriber may have disposed or reset during that notification.
    if (run !== current) return;

    const req = {
      messages: history
        .filter((m) => m.content !== "")
        .map(({ role, content }) => ({ role, content })),
      metadata: options.metadata,
    };
    runStream(options.adapter, req, run.controller.signal, (c) => onChunk(run, c)).then(
      () => finish(run, { status: "done" }, "idle", false),
      (e: unknown) =>
        finish(
          run,
          { status: "error", error: e instanceof Error ? e.message : String(e) },
          "error",
          true,
        ),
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
    open: () => set({ open: true, unread: 0 }),
    close: () => set({ open: false, expanded: false }),
    toggle: () =>
      state.open ? set({ open: false, expanded: false }) : set({ open: true, unread: 0 }),
    expand: (on) => set({ expanded: on ?? !state.expanded }),
    push(m) {
      set({
        ...(m.role === "assistant" ? unread(m.content) : {}),
        messages: [
          ...state.messages,
          { ...m, id: createId(), status: "done", createdAt: Date.now() },
        ],
      });
    },
    reset() {
      abortCurrent();
      set({ messages: [], status: "idle", unread: 0 });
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
      if (current) finish(current, { status: "aborted" }, "idle", true);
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
