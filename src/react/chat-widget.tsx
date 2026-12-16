import { type ComponentType, type ReactNode, useState } from "react";
import { createChat } from "../core/chat";
import type { ChatAdapter, Chat as ChatStore } from "../core/types";
import { Action, Actions, type ActionsOptions } from "./actions";
import { AvatarFace, type AvatarRenderer, type AvatarShape } from "./avatar";
import { type AttachmentOptions, Composer } from "./composer";
import {
  type AvatarPlacement,
  type FeedbackOptions,
  type Labels,
  type MobileMode,
  type PanelBackground,
  type ReplyAnimation,
  type Surface,
  type ThinkingStyle,
  type TimestampOptions,
  useChatContext,
} from "./context";
import { Back, Close, Expand, Header, Title, TitleBadge } from "./header";
import { Conversations, Home, type HomeOptions } from "./home";
import { Icon, XIcon } from "./icons";
import { Launcher } from "./launcher";
import { Menu, type MenuOptions } from "./menu";
import { Messages } from "./messages";
import { Notice, NoticeDismiss, type NoticeOptions } from "./notice";
import { Panel } from "./panel";
import { Popups } from "./popups";
import { Root } from "./root";
import { Suggestions, type SuggestionsOptions } from "./suggestions";
import { useChat } from "./use-chat";

type Source = { chat: ChatStore; adapter?: never } | { adapter: ChatAdapter; chat?: never };

export type ChatWidgetProps = Source & {
  title?: string;
  /** A small pill after the title, such as "Beta". */
  badge?: string;
  labels?: Partial<Labels>;
  avatar?: AvatarRenderer;
  /** Where the avatar shows. Default `header`; `messages` moves it beside replies. */
  avatarPlacement?: AvatarPlacement;
  /** The avatar's corner. Default `circle`. */
  avatarShape?: AvatarShape;
  /** A custom panel background; the host owns the text contrast on it. */
  background?: PanelBackground;
  top?: ReactNode;
  bottom?: ReactNode;
  empty?: ReactNode;
  suggestions?: string[] | SuggestionsOptions;
  notice?: NoticeOptions;
  actions?: ActionsOptions;
  /** Photo attachments are off by default; `true` accepts image/* up to 4. */
  attachments?: boolean | AttachmentOptions;
  /** Buttons drawn inside the composer before attach and send, such as emoji, voice or GIF. */
  tools?: ReactNode;
  /** Time separators and per-message times. Off by default. */
  timestamps?: TimestampOptions;
  /** Like and dislike controls under finished replies. Off by default. */
  feedback?: FeedbackOptions;
  /** Indicator used before a reply streams. Default `orb`. */
  thinking?: ThinkingStyle;
  /** How a new assistant reply enters. Default `grow`; the motion lives in `motion.css`. */
  replyAnimation?: ReplyAnimation;
  /** A header menu; host entries and an optional "start over" item. */
  menu?: MenuOptions;
  /** A home screen shown while the conversation is empty; the host supplies its content. */
  home?: HomeOptions;
  /** Panel material. Default `solid`. */
  surface?: Surface;
  /** How the panel fills a small screen. Default `sheet`. */
  mobile?: MobileMode;
  components?: { Markdown?: ComponentType<{ text: string }> };
  unstyled?: boolean;
  position?: "end" | "start";
  /** Forces a colour scheme; without it the widget follows the OS. */
  theme?: "light" | "dark";
  className?: string;
  /** Previews of replies that arrive while the panel is closed. Default true. */
  popups?: boolean;
};

const slot = (name: "top" | "bottom", node: ReactNode) =>
  node ? <div data-widgo-slot={name}>{node}</div> : null;

function PresetNotice({ notice }: { notice: NoticeOptions }) {
  const { labels } = useChatContext();
  const caption = notice.variant === "caption";
  const mode = notice.dismiss ?? (caption ? "none" : "icon");
  const label = notice.dismissLabel ?? labels.dismiss;
  return (
    <Notice variant={notice.variant} data-placement={notice.placement ?? "top"}>
      {notice.content}
      {mode !== "none" && (
        <NoticeDismiss aria-label={label}>{mode === "text" ? label : undefined}</NoticeDismiss>
      )}
    </Notice>
  );
}

function PresetActions({
  options,
  placement,
}: {
  options: ActionsOptions;
  placement: "top" | "bottom";
}) {
  if (options.items.length === 0) return null;
  const variant = options.variant ?? "flat";
  return (
    <Actions placement={placement} layout={options.layout}>
      {options.items.map((item) => {
        const icon = item.icon ? (
          <span data-widgo-action-icon="" aria-hidden="true">
            {item.icon}
          </span>
        ) : null;
        const end = item.iconPlacement === "end";
        return (
          <Action
            key={item.label}
            href={item.href}
            onSelect={item.onSelect}
            variant={item.variant ?? variant}
          >
            {icon && !end ? icon : null}
            {item.label}
            {icon && end ? icon : null}
          </Action>
        );
      })}
    </Actions>
  );
}

/** Everything inside the root: the launcher, the panel and its body, chosen by the view. */
function Preset({ chat, props }: { chat: ChatStore; props: ChatWidgetProps }) {
  const { view } = useChatContext();
  const {
    title = "Chat",
    avatar,
    avatarPlacement = "header",
    avatarShape = "circle",
    top,
    bottom,
    empty,
    suggestions,
    notice,
    actions,
    menu,
    home,
  } = props;
  const noticeAt = notice?.placement ?? "top";
  // A caption belongs to the conversation, not the frame: it ignores placement.
  const caption = notice?.variant === "caption";
  const hasMenu = Boolean(menu && ((menu.items?.length ?? 0) > 0 || menu.newConversation));
  const expanded = useChat(chat, (s) => s.expanded);
  const status = useChat(chat, (s) => s.status);
  const avatarNode = typeof avatar === "function" ? avatar({ status }) : avatar;
  const noMessages = useChat(chat, (s) => s.messages.length === 0);
  const followUps = useChat(chat, (s) => {
    const latest = s.messages
      .slice()
      .reverse()
      .find((m) => m.role === "assistant");
    const settled =
      latest &&
      latest.status !== "pending" &&
      latest.status !== "thinking" &&
      latest.status !== "streaming";
    return settled ? latest.suggestions : undefined;
  });
  const own = noMessages
    ? Array.isArray(suggestions)
      ? suggestions
      : suggestions?.items
    : followUps;
  return (
    <>
      {props.popups !== false && <Popups />}
      <Launcher>
        {/* Both stay mounted so CSS can cross-fade them on the root's data-state. */}
        <Icon d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12Z" data-widgo-icon="open" />
        <XIcon data-widgo-icon="close" />
      </Launcher>
      <Panel>
        <Header>
          {avatarNode && avatarPlacement !== "messages" && (
            <span data-widgo-avatar="" data-avatar-shape={avatarShape}>
              <AvatarFace content={avatarNode} />
            </span>
          )}
          {home && view !== "home" && <Back />}
          <Title>
            {title}
            {props.badge ? <TitleBadge>{props.badge}</TitleBadge> : null}
          </Title>
          {hasMenu && menu ? (
            <Menu items={menu.items} newConversation={menu.newConversation} />
          ) : null}
          <Expand>
            <Icon
              d={
                expanded
                  ? "M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"
                  : "M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"
              }
              data-widgo-icon={expanded ? "collapse" : "expand"}
            />
          </Expand>
          <Close>
            <XIcon />
          </Close>
        </Header>
        {home && view === "home" ? (
          <div data-widgo-view="home">
            <Home options={home} />
          </div>
        ) : home && view === "conversations" ? (
          <div data-widgo-view="conversations">
            <Conversations options={home} />
          </div>
        ) : (
          // Home replaces the whole body below the header; the chat keeps the fixed order.
          <div data-widgo-view="chat">
            {notice && !caption && noticeAt === "top" && <PresetNotice notice={notice} />}
            {slot("top", top)}
            {actions?.placement === "top" && <PresetActions options={actions} placement="top" />}
            <Messages
              empty={empty}
              before={caption && notice ? <PresetNotice notice={notice} /> : undefined}
            />
            {own?.length ? (
              <Suggestions
                items={own}
                layout={Array.isArray(suggestions) ? undefined : suggestions?.layout}
              />
            ) : null}
            {slot("bottom", bottom)}
            {notice && !caption && noticeAt === "bottom" && <PresetNotice notice={notice} />}
            {actions && actions.placement !== "top" && (
              <PresetActions options={actions} placement="bottom" />
            )}
            <Composer attachments={props.attachments} tools={props.tools} />
          </div>
        )}
      </Panel>
    </>
  );
}

/** The zero-config chat window: every primitive assembled, with positional slots. */
export function ChatWidget(props: ChatWidgetProps): React.JSX.Element {
  const { adapter } = props;
  const [owned] = useState(() => (adapter ? createChat({ adapter }) : null));
  const chat = (props.chat ?? owned) as ChatStore;
  return (
    <Root
      chat={chat}
      labels={props.labels}
      markdown={props.components?.Markdown}
      position={props.position}
      unstyled={props.unstyled}
      className={props.className}
      data-theme={props.theme}
      timestamps={props.timestamps}
      feedback={props.feedback}
      thinking={props.thinking}
      replyAnimation={props.replyAnimation}
      home={Boolean(props.home)}
      surface={props.surface}
      mobile={props.mobile}
      avatar={props.avatar}
      avatarPlacement={props.avatarPlacement}
      avatarShape={props.avatarShape}
      background={props.background}
    >
      <Preset chat={chat} props={props} />
    </Root>
  );
}
