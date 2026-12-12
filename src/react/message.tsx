import {
  type ComponentType,
  createContext,
  forwardRef,
  type HTMLAttributes,
  memo,
  type NamedExoticComponent,
  type RefAttributes,
  useContext,
  useEffect,
  useState,
} from "react";
import type { Message as MessageType } from "../core/types";
import { useChatContext } from "./context";
import { Text } from "./text";

export type MessageProps = {
  message: MessageType;
  markdown?: ComponentType<{ text: string }>;
} & Omit<HTMLAttributes<HTMLDivElement>, "children">;

// Messages that exist when the list first renders skip the enter animation.
export const InitialIds: React.Context<ReadonlySet<string> | null> =
  createContext<ReadonlySet<string> | null>(null);

// memo: a streaming delta replaces only one message object, so the others skip re-rendering.
export const Message: NamedExoticComponent<MessageProps & RefAttributes<HTMLDivElement>> = memo(
  forwardRef<HTMLDivElement, MessageProps>(function Message(
    { message, markdown: own, ...rest },
    ref,
  ) {
    const { chat, labels, markdown } = useChatContext();
    const [mounted, setMounted] = useState(useContext(InitialIds)?.has(message.id) ?? false);

    // A frame after insertion, so CSS sees the unmounted state first and transitions from it.
    useEffect(() => {
      if (mounted) return;
      const frame = requestAnimationFrame(() => setMounted(true));
      return () => cancelAnimationFrame(frame);
    }, [mounted]);

    const Markdown = own ?? markdown;
    const { role, status } = message;
    return (
      <div
        {...rest}
        ref={ref}
        data-widgo-message=""
        data-role={role}
        data-status={status}
        data-mounted={mounted ? "" : undefined}
      >
        {message.content &&
          (role === "assistant" && Markdown ? (
            <Markdown text={message.content} />
          ) : (
            <Text text={message.content} />
          ))}
        {(status === "pending" || (status === "thinking" && !message.label)) && (
          <span data-widgo-typing="" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        )}
        {status === "thinking" && message.label && <span data-widgo-label="">{message.label}</span>}
        {status === "error" && (
          <span data-widgo-error="">
            {message.error}
            <button type="button" data-widgo-retry="" onClick={() => chat.retry()}>
              {labels.retry}
            </button>
          </span>
        )}
      </div>
    );
  }),
);
