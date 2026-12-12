import type { ChatAdapter, ChatChunk } from "../../src/core/types";

type Item = ChatChunk | string | Error | null;

/** An adapter whose stream the test drives by hand: `emit` a chunk, `end()` to finish. */
export function controlled(): {
  adapter: ChatAdapter;
  emit(item: ChatChunk | string | Error): void;
  end(): void;
} {
  const queue: Item[] = [];
  let wake: (() => void) | null = null;
  const push = (item: Item) => {
    queue.push(item);
    wake?.();
    wake = null;
  };
  const adapter: ChatAdapter = {
    async *send() {
      for (;;) {
        while (queue.length === 0) {
          await new Promise<void>((resolve) => {
            wake = resolve;
          });
        }
        const item = queue.shift();
        if (item === null || item === undefined) return;
        if (item instanceof Error) throw item;
        yield item;
      }
    },
  };
  return { adapter, emit: push, end: () => push(null) };
}
