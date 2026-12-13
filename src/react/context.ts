import { type ComponentType, createContext, type RefObject, useContext } from "react";
import type { Chat } from "../core/types";

export type Labels = {
  open: string;
  close: string;
  expand: string;
  collapse: string;
  send: string;
  stop: string;
  placeholder: string;
  retry: string;
  /**
   * Added to the launcher's name while messages are unread; `{n}` is the count. It follows
   * `open` after ", ", unless it contains `{open}` to place the open label itself.
   */
  unread: string;
  dismiss: string;
};

export const defaultLabels: Labels = {
  open: "Open chat",
  close: "Close chat",
  expand: "Expand chat",
  collapse: "Collapse chat",
  send: "Send",
  stop: "Stop",
  placeholder: "Type a message…",
  retry: "Retry",
  unread: "{n} unread",
  dismiss: "Dismiss",
};

export type ChatContextValue = {
  chat: Chat;
  ids: { panel: string; title: string };
  labels: Labels;
  /** Renders finished assistant text: in messages, and in the live region announcing it. */
  markdown?: ComponentType<{ text: string }>;
  launcherRef: RefObject<HTMLButtonElement | null>;
  fullscreen: boolean;
  setFullscreen(b: boolean): void;
};

export const ChatContext: React.Context<ChatContextValue | null> =
  createContext<ChatContextValue | null>(null);

export function useChatContext(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("Chat parts must be used inside <Chat.Root>");
  return ctx;
}
