import { type ComponentType, type ReactNode, useState } from "react";
import { createChat } from "../core/chat";
import type { ChatAdapter, Chat as ChatStore, Status } from "../core/types";
import { Composer } from "./composer";
import type { Labels } from "./context";
import { Close, Expand, Header, Title } from "./header";
import { Launcher } from "./launcher";
import { Message } from "./message";
import { Messages } from "./messages";
import { Panel } from "./panel";
import { Root } from "./root";
import { useChat } from "./use-chat";

type Source = { chat: ChatStore; adapter?: never } | { adapter: ChatAdapter; chat?: never };

export type ChatWidgetProps = Source & {
  title?: string;
  labels?: Partial<Labels>;
  avatar?: ReactNode | ((p: { status: Status }) => ReactNode);
  top?: ReactNode;
  bottom?: ReactNode;
  empty?: ReactNode;
  suggestions?: string[];
  components?: { Markdown?: ComponentType<{ text: string }> };
  unstyled?: boolean;
  position?: "end" | "start";
  /** Forces a colour scheme; without it the widget follows the OS. */
  theme?: "light" | "dark";
  className?: string;
};

const icon = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor" };
const stroke = { strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const slot = (name: "top" | "bottom", node: ReactNode) =>
  node ? <div data-widgo-slot={name}>{node}</div> : null;

function Suggestions({ chat, items }: { chat: ChatStore; items: string[] }) {
  const empty = useChat(chat, (s) => s.messages.length === 0);
  if (!empty || items.length === 0) return null;
  return (
    // biome-ignore lint/a11y/useSemanticElements: the spec fixes div[role=group]; a fieldset brings default styling
    <div data-widgo-suggestions="" role="group">
      {items.map((text) => (
        <button key={text} type="button" data-widgo-suggestion="" onClick={() => chat.send(text)}>
          {text}
        </button>
      ))}
    </div>
  );
}

function Avatar({ chat, avatar }: { chat: ChatStore; avatar: ChatWidgetProps["avatar"] }) {
  const status = useChat(chat, (s) => s.status);
  const node = typeof avatar === "function" ? avatar({ status }) : avatar;
  return node ? <span data-widgo-avatar="">{node}</span> : null;
}

/** The zero-config chat window: every primitive assembled, with positional slots. */
export function ChatWidget(props: ChatWidgetProps): React.JSX.Element {
  const { adapter, title = "Chat", avatar, top, bottom, empty, suggestions, components } = props;
  const Markdown = components?.Markdown;
  const [owned] = useState(() => (adapter ? createChat({ adapter }) : null));
  const chat = (props.chat ?? owned) as ChatStore;
  return (
    <Root
      chat={chat}
      labels={props.labels}
      position={props.position}
      unstyled={props.unstyled}
      className={props.className}
      data-theme={props.theme}
    >
      <Launcher>
        <svg {...icon} {...stroke} aria-hidden="true">
          <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12Z" />
        </svg>
      </Launcher>
      <Panel>
        <Header>
          {avatar && <Avatar chat={chat} avatar={avatar} />}
          <Title>{title}</Title>
          <Expand>
            <svg {...icon} {...stroke} aria-hidden="true">
              <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
            </svg>
          </Expand>
          <Close>
            <svg {...icon} {...stroke} aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </Close>
        </Header>
        {slot("top", top)}
        <Messages
          empty={empty}
          render={Markdown ? (m) => <Message message={m} markdown={Markdown} /> : undefined}
        />
        {suggestions && <Suggestions chat={chat} items={suggestions} />}
        {slot("bottom", bottom)}
        <Composer />
      </Panel>
    </Root>
  );
}
