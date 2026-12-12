import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { Chat, ChatState } from "../core/types";

function memoSelect<T>(read: () => ChatState, select: (s: ChatState) => T): () => T {
  let lastState: ChatState | undefined;
  let lastResult: T;
  return () => {
    const state = read();
    if (state !== lastState) {
      lastState = state;
      lastResult = select(state);
    }
    return lastResult;
  };
}

export function useChat<T>(chat: Chat, select: (s: ChatState) => T): T {
  // The server snapshot must be stable, so it is the state at first render.
  const initial = useMemo(() => chat.getState(), [chat]);
  // Memoise on the last state so selectors that build objects don't loop useSyncExternalStore.
  const getSnapshot = useMemo(() => memoSelect(() => chat.getState(), select), [chat, select]);
  const getServerSnapshot = useMemo(() => memoSelect(() => initial, select), [initial, select]);
  const subscribe = useCallback((l: () => void) => chat.subscribe(l), [chat]);
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
