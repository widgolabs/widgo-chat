import {
  type ForwardRefExoticComponent,
  Fragment,
  forwardRef,
  type HTMLAttributes,
  type ReactNode,
  type RefAttributes,
  useMemo,
  useRef,
} from "react";
import type { ChatState, Message as MessageType } from "../core/types";
import { useChatContext } from "./context";
import { InitialIds, Message } from "./message";
import { composeRefs } from "./slot";
import { useChat } from "./use-chat";
import { useStickToBottom } from "./use-stick-to-bottom";

export type MessagesProps = {
  render?: (m: MessageType) => ReactNode;
  empty?: ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, "children">;

const selectMessages = (s: ChatState) => s.messages;

export const Messages: ForwardRefExoticComponent<MessagesProps & RefAttributes<HTMLDivElement>> =
  forwardRef<HTMLDivElement, MessagesProps>(function Messages(
    { render, empty, onScroll, ...rest },
    ref,
  ) {
    const { chat } = useChatContext();
    const messages = useChat(chat, selectMessages);
    const initial = useRef<ReadonlySet<string> | null>(null);
    initial.current ??= new Set(messages.map((m) => m.id));
    const stick = useStickToBottom();
    const composed = useMemo(() => composeRefs(ref, stick.scrollRef), [ref, stick.scrollRef]);

    return (
      <div
        {...rest}
        ref={composed}
        data-widgo-messages=""
        onScroll={(e) => {
          onScroll?.(e);
          stick.onScroll();
        }}
      >
        <div ref={stick.contentRef} data-widgo-messages-content="">
          <InitialIds.Provider value={initial.current}>
            {messages.length === 0
              ? empty
              : messages.map((m) => (
                  <Fragment key={m.id}>{render?.(m) ?? <Message message={m} />}</Fragment>
                ))}
          </InitialIds.Provider>
        </div>
      </div>
    );
  });
