import {
  type ButtonHTMLAttributes,
  type ForwardRefExoticComponent,
  forwardRef,
  type MouseEvent,
  type RefAttributes,
  useMemo,
} from "react";
import type { ChatState } from "../core/types";
import { useChatContext } from "./context";
import { composeRefs, Slot } from "./slot";
import { useChat } from "./use-chat";

const selectOpen = (s: ChatState) => s.open;
const selectUnread = (s: ChatState) => s.unread;

export type LauncherProps = { asChild?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>;

/** The button that opens and closes the panel, with an unread badge while closed. */
export const Launcher: ForwardRefExoticComponent<LauncherProps & RefAttributes<HTMLButtonElement>> =
  forwardRef<HTMLButtonElement, LauncherProps>(function Launcher(
    { asChild = false, onClick, children, ...rest },
    ref,
  ) {
    const { chat, ids, labels, launcherRef } = useChatContext();
    const open = useChat(chat, selectOpen);
    const unread = useChat(chat, selectUnread);
    const composed = useMemo(() => composeRefs(ref, launcherRef), [ref, launcherRef]);
    // `unread` may place the open label itself with {open}; otherwise it follows it after ", ".
    const count = labels.unread.replace("{n}", String(unread));
    const name = open
      ? labels.close
      : unread > 0
        ? count.includes("{open}")
          ? count.replace("{open}", labels.open)
          : `${labels.open}, ${count}`
        : labels.open;
    const props = {
      "aria-label": name,
      ...rest,
      ref: composed,
      "data-widgo-launcher": "",
      "aria-expanded": open,
      "aria-controls": ids.panel,
      onClick: (e: MouseEvent<HTMLButtonElement>) => {
        onClick?.(e);
        if (!e.defaultPrevented) chat.toggle();
      },
    };
    // asChild hands rendering to the child, so a custom launcher draws its own badge.
    return asChild ? (
      <Slot {...props}>{children}</Slot>
    ) : (
      <button type="button" {...props}>
        {children}
        {unread > 0 && (
          <span data-widgo-badge="" aria-hidden="true">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
    );
  });
