import type { Chat as ChatStore } from "../core/types";
import { Composer } from "./composer";
import { Close, Expand, Header, Title } from "./header";
import { Launcher } from "./launcher";
import { Message } from "./message";
import { Messages } from "./messages";
import { Panel } from "./panel";
import { Popups } from "./popups";
import { Root } from "./root";

/** The store type, merged with the namespace so `Chat` names both. */
export interface Chat extends ChatStore {}

/** Unstyled-by-composition parts for building a custom chat window. */
export const Chat: {
  Root: typeof Root;
  Launcher: typeof Launcher;
  Panel: typeof Panel;
  Header: typeof Header;
  Title: typeof Title;
  Close: typeof Close;
  Expand: typeof Expand;
  Messages: typeof Messages;
  Message: typeof Message;
  Composer: typeof Composer;
  Popups: typeof Popups;
} = {
  Root: Root,
  Launcher: Launcher,
  Panel: Panel,
  Header: Header,
  Title: Title,
  Close: Close,
  Expand: Expand,
  Messages: Messages,
  Message: Message,
  Composer: Composer,
  Popups: Popups,
};
