import {
  type ForwardRefExoticComponent,
  forwardRef,
  type HTMLAttributes,
  type ReactNode,
  type RefAttributes,
  useEffect,
  useRef,
} from "react";
import type { Chat as ChatStore } from "../core/types";
import { useChatContext } from "./context";
import { Icon } from "./icons";
import { useChat } from "./use-chat";

/** A stored conversation the host lists on the home screen; the widget keeps no copy. */
export type ConversationSummary = {
  id: string;
  title: string;
  preview?: string;
  updatedAt?: number;
  unread?: boolean;
};

export type HomeOptions = {
  /** A large greeting, such as "Hey there 👋\nHow can we help?". Newlines are kept. */
  title: ReactNode;
  subtitle?: ReactNode;
  /** Default `labels.startConversation`. */
  startLabel?: string;
  conversations?: ConversationSummary[];
  /** The host loads the conversation, usually through `chat.load(messages)`. */
  onSelectConversation?: (id: string, chat: ChatStore) => void;
  /** Default `labels.conversations`. */
  conversationsLabel?: string;
};

export type HomeProps = { options: HomeOptions } & HTMLAttributes<HTMLDivElement>;

export type ConversationsProps = { options: HomeOptions } & HTMLAttributes<HTMLDivElement>;

const MINUTE = 60_000;

/** Short and localisable: now, 5m, 3h, 2d. */
const ago = (ms: number): string => {
  const minutes = Math.round((Date.now() - ms) / MINUTE);
  if (minutes < 60) return minutes < 1 ? "now" : `${minutes}m`;
  return minutes < 1440 ? `${Math.round(minutes / 60)}h` : `${Math.round(minutes / 1440)}d`;
};

const arrow = "M12 19V5M5.5 11.5 12 5l6.5 6.5";

/** The opening screen: a big greeting, the way into the chat, and stored conversations. */
export const Home: ForwardRefExoticComponent<HomeProps & RefAttributes<HTMLDivElement>> =
  forwardRef<HTMLDivElement, HomeProps>(function Home({ options, ...rest }, ref) {
    const { chat, labels, setView, showChat } = useChatContext();
    const open = useChat(chat, (s) => s.open);
    const heading = useRef<HTMLHeadingElement | null>(null);
    const conversations = options.conversations ?? [];

    // A panel that opens on home has no composer to focus, so the heading takes focus instead.
    useEffect(() => {
      if (open) heading.current?.focus();
    }, [open]);

    return (
      <div {...rest} ref={ref} data-widgo-home="">
        <div data-widgo-home-head="">
          <h3 ref={heading} tabIndex={-1} data-widgo-home-title="">
            {options.title}
          </h3>
          {options.subtitle ? <p data-widgo-home-subtitle="">{options.subtitle}</p> : null}
        </div>
        <button type="button" data-widgo-home-row="start" onClick={showChat}>
          <Icon d={arrow} size={16} />
          {options.startLabel ?? labels.startConversation}
        </button>
        {conversations.length > 0 ? (
          <button
            type="button"
            data-widgo-home-row="conversations"
            onClick={() => setView("conversations")}
          >
            {options.conversationsLabel ?? labels.conversations}
            <span data-widgo-home-count="">{conversations.length}</span>
            <Icon d="m9 6 6 6-6 6" size={16} />
          </button>
        ) : null}
      </div>
    );
  });

/** The stored conversations, one button each; picking one is the host's to load. */
export const Conversations: ForwardRefExoticComponent<
  ConversationsProps & RefAttributes<HTMLDivElement>
> = forwardRef<HTMLDivElement, ConversationsProps>(function Conversations(
  { options, ...rest },
  ref,
) {
  const { chat, labels, showChat } = useChatContext();
  const open = useChat(chat, (s) => s.open);
  const first = useRef<HTMLButtonElement | null>(null);
  const items = options.conversations ?? [];
  const listLabel = options.conversationsLabel ?? labels.conversations;

  useEffect(() => {
    if (open) first.current?.focus();
  }, [open]);

  return (
    <div {...rest} ref={ref} data-widgo-conversations="">
      {/* biome-ignore lint/a11y/noRedundantRoles: the spec fixes role=list on the conversation list */}
      <ul role="list" aria-label={listLabel} data-widgo-conversation-list="">
        {items.map((item, index) => (
          <li key={item.id}>
            <button
              ref={index === 0 ? first : undefined}
              type="button"
              data-widgo-conversation=""
              onClick={() => {
                options.onSelectConversation?.(item.id, chat);
                showChat();
              }}
            >
              <span data-widgo-conversation-text="">
                <span data-widgo-conversation-title="">{item.title}</span>
                {item.preview ? (
                  <span data-widgo-conversation-preview="">{item.preview}</span>
                ) : null}
              </span>
              {item.updatedAt !== undefined ? (
                <time
                  data-widgo-conversation-time=""
                  dateTime={new Date(item.updatedAt).toISOString()}
                >
                  {ago(item.updatedAt)}
                </time>
              ) : null}
              {item.unread ? <span data-widgo-conversation-unread="" aria-hidden="true" /> : null}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
});
