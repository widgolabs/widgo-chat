import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { Chat, ChatState } from "../core/types";

export function useChat<T>(chat: Chat, select: (s: ChatState) => T): T {
  // The server snapshot must be stable, so it is the state at first render.
  const initial = useMemo(() => chat.getState(), [chat]);
  // Memoise on the last state so selectors that build objects don't loop useSyncExternalStore.
  const getSnapshot = useMemo(() => {
    let lastState: ChatState | undefined;
    let lastResult: T;
    return () => {
      const state = chat.getState();
      if (state !== lastState) {
        lastState = state;
        lastResult = select(state);
      }
      return lastResult;
    };
  }, [chat, select]);
  const getServerSnapshot = useCallback(() => select(initial), [initial, select]);
  const subscribe = useCallback((l: () => void) => chat.subscribe(l), [chat]);
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
