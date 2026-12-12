import {
  type ButtonHTMLAttributes,
  type ForwardRefExoticComponent,
  forwardRef,
  type HTMLAttributes,
  type MouseEvent,
  type RefAttributes,
} from "react";
import type { ChatState } from "../core/types";
import { useChatContext } from "./context";
import { Slot } from "./slot";
import { useChat } from "./use-chat";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

const selectExpanded = (s: ChatState) => s.expanded;

export const Header: ForwardRefExoticComponent<
  HTMLAttributes<HTMLDivElement> & RefAttributes<HTMLDivElement>
> = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function Header(props, ref) {
  return <div {...props} ref={ref} data-widgo-header="" />;
});

/** The panel's accessible name: the panel's `aria-labelledby` points here. */
export const Title: ForwardRefExoticComponent<
  HTMLAttributes<HTMLHeadingElement> & RefAttributes<HTMLHeadingElement>
> = forwardRef<HTMLHeadingElement, HTMLAttributes<HTMLHeadingElement>>(function Title(props, ref) {
  const { ids } = useChatContext();
  return <h2 {...props} ref={ref} id={ids.title} data-widgo-title="" />;
});

export type CloseProps = { asChild?: boolean } & ButtonProps;

export const Close: ForwardRefExoticComponent<CloseProps & RefAttributes<HTMLButtonElement>> =
  forwardRef<HTMLButtonElement, CloseProps>(function Close(
    { asChild = false, onClick, children, ...rest },
    ref,
  ) {
    const { chat, labels } = useChatContext();
    const props = {
      "aria-label": labels.close,
      ...rest,
      ref,
      "data-widgo-close": "",
      onClick: (e: MouseEvent<HTMLButtonElement>) => {
        onClick?.(e);
        if (!e.defaultPrevented) chat.close();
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

export const Expand: ForwardRefExoticComponent<ButtonProps & RefAttributes<HTMLButtonElement>> =
  forwardRef<HTMLButtonElement, ButtonProps>(function Expand({ onClick, ...rest }, ref) {
    const { chat, labels } = useChatContext();
    const expanded = useChat(chat, selectExpanded);
    return (
      <button
        type="button"
        aria-label={expanded ? labels.collapse : labels.expand}
        {...rest}
        ref={ref}
        data-widgo-expand=""
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) chat.expand(!expanded);
        }}
      />
    );
  });
