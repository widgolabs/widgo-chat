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

export type LauncherProps = { asChild?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>;

/** The button that opens and closes the panel. */
export const Launcher: ForwardRefExoticComponent<LauncherProps & RefAttributes<HTMLButtonElement>> =
  forwardRef<HTMLButtonElement, LauncherProps>(function Launcher(
    { asChild = false, onClick, children, ...rest },
    ref,
  ) {
    const { chat, ids, labels, launcherRef } = useChatContext();
    const open = useChat(chat, selectOpen);
    const composed = useMemo(() => composeRefs(ref, launcherRef), [ref, launcherRef]);
    const props = {
      "aria-label": open ? labels.close : labels.open,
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
    return asChild ? (
      <Slot {...props}>{children}</Slot>
    ) : (
      <button type="button" {...props}>
        {children}
      </button>
    );
  });
