import { createId } from "./id";
import type { Chat, ChatState, CreateChatOptions } from "./types";

export function createChat(options: CreateChatOptions): Chat {
  let state: ChatState = {
    open: false,
    expanded: false,
    status: "idle",
    messages: options.initialMessages ?? [],
  };
  const listeners = new Set<() => void>();

  // State is replaced, never mutated, so useSyncExternalStore sees a new reference per change.
  const set = (patch: Partial<ChatState>): void => {
    const changed = (Object.keys(patch) as (keyof ChatState)[]).some((k) => patch[k] !== state[k]);
    if (!changed) return;
    state = { ...state, ...patch };
    for (const l of [...listeners]) l();
  };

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
    reset: () => set({ messages: [] }),
    // Request lifecycle arrives with the stream runner.
    send() {},
    stop() {},
    retry() {},
    dispose() {},
  };
}
