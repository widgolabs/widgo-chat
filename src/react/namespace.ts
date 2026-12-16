import type { Chat as ChatStore } from "../core/types";
import { Action, Actions } from "./actions";
import { Composer } from "./composer";
import { Back, Close, Expand, Header, Title, TitleBadge } from "./header";
import { Conversations, Home } from "./home";
import { Launcher } from "./launcher";
import { Menu, MenuItemPart, MenuTrigger } from "./menu";
import { Message, MessageAvatar } from "./message";
import { Messages } from "./messages";
import { Notice, NoticeDismiss } from "./notice";
import { Panel } from "./panel";
import { Popups } from "./popups";
import { Root } from "./root";
import { Suggestions } from "./suggestions";

/** The store type, merged with the namespace so `Chat` names both. */
export interface Chat extends ChatStore {}

/** Unstyled-by-composition parts for building a custom chat window. */
export const Chat: {
  Root: typeof Root;
  Launcher: typeof Launcher;
  Panel: typeof Panel;
  Header: typeof Header;
  Title: typeof Title;
  TitleBadge: typeof TitleBadge;
  Back: typeof Back;
  Close: typeof Close;
  Expand: typeof Expand;
  Menu: typeof Menu;
  MenuTrigger: typeof MenuTrigger;
  MenuItem: typeof MenuItemPart;
  Messages: typeof Messages;
  Message: typeof Message;
  MessageAvatar: typeof MessageAvatar;
  Composer: typeof Composer;
  Popups: typeof Popups;
  Notice: typeof Notice;
  NoticeDismiss: typeof NoticeDismiss;
  Actions: typeof Actions;
  Action: typeof Action;
  Suggestions: typeof Suggestions;
  Home: typeof Home;
  Conversations: typeof Conversations;
} = {
  Root: Root,
  Launcher: Launcher,
  Panel: Panel,
  Header: Header,
  Title: Title,
  TitleBadge: TitleBadge,
  Back: Back,
  Close: Close,
  Expand: Expand,
  Menu: Menu,
  MenuTrigger: MenuTrigger,
  MenuItem: MenuItemPart,
  Messages: Messages,
  Message: Message,
  MessageAvatar: MessageAvatar,
  Composer: Composer,
  Popups: Popups,
  Notice: Notice,
  NoticeDismiss: NoticeDismiss,
  Actions: Actions,
  Action: Action,
  Suggestions: Suggestions,
  Home: Home,
  Conversations: Conversations,
};
