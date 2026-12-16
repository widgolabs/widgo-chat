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
import { Icon } from "./icons";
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

/** A small marker after the title, such as "Beta". The unread count keeps `data-widgo-badge`. */
export const TitleBadge: ForwardRefExoticComponent<
  HTMLAttributes<HTMLSpanElement> & RefAttributes<HTMLSpanElement>
> = forwardRef<HTMLSpanElement, HTMLAttributes<HTMLSpanElement>>(function TitleBadge(props, ref) {
  return <span {...props} ref={ref} data-widgo-title-badge="" />;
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

/** Returns to the home view; the preset shows it only when a home screen exists. */
export const Back: ForwardRefExoticComponent<ButtonProps & RefAttributes<HTMLButtonElement>> =
  forwardRef<HTMLButtonElement, ButtonProps>(function Back({ onClick, ...rest }, ref) {
    const { labels, setView } = useChatContext();
    return (
      <button
        type="button"
        aria-label={labels.back}
        {...rest}
        ref={ref}
        data-widgo-back=""
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) setView("home");
        }}
      >
        <Icon d="M19 12H5M11 18l-6-6 6-6" size={18} />
      </button>
    );
  });
