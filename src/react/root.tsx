import {
  type ComponentType,
  type ForwardRefExoticComponent,
  forwardRef,
  type HTMLAttributes,
  type RefAttributes,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Chat } from "../core/types";
import { ChatContext, type ChatContextValue, defaultLabels, type Labels } from "./context";
import { useChat } from "./use-chat";

export type RootProps = {
  chat: Chat;
  labels?: Partial<Labels>;
  /** Renderer for assistant text, such as `Markdown` from `@widgo/react/markdown`. */
  markdown?: ComponentType<{ text: string }>;
  position?: "end" | "start";
  unstyled?: boolean;
} & HTMLAttributes<HTMLDivElement>;

// forwardRef rather than ref-as-prop so the ref also works under React 18.
export const Root: ForwardRefExoticComponent<RootProps & RefAttributes<HTMLDivElement>> =
  forwardRef<HTMLDivElement, RootProps>(function Root(
    { chat, labels, markdown, position = "end", unstyled = false, children, ...rest },
    ref,
  ) {
    const base = useId();
    const launcherRef = useRef<HTMLButtonElement | null>(null);
    const [fullscreen, setFullscreen] = useState(false);
    const open = useChat(chat, (s) => s.open);
    const expanded = useChat(chat, (s) => s.expanded);
    const status = useChat(chat, (s) => s.status);
    const unread = useChat(chat, (s) => s.unread);

    // Unmounting ends any in-flight request.
    useEffect(() => () => chat.dispose(), [chat]);

    // Spread the label overrides' values so a new `labels` object each render doesn't churn context.
    const merged = { ...defaultLabels, ...labels };
    // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the label values on purpose
    const mergedLabels = useMemo(() => merged, Object.values(merged));
    const value = useMemo<ChatContextValue>(
      () => ({
        chat,
        ids: { panel: `${base}-panel`, title: `${base}-title` },
        labels: mergedLabels,
        markdown,
        launcherRef,
        fullscreen,
        setFullscreen,
      }),
      [chat, base, mergedLabels, markdown, fullscreen],
    );

    return (
      <ChatContext.Provider value={value}>
        <div
          {...rest}
          ref={ref}
          data-widgo-root=""
          data-styled={unstyled ? "false" : "true"}
          data-position={position}
          data-state={open ? "open" : "closed"}
          data-status={status}
          data-expanded={expanded ? "" : undefined}
          data-fullscreen={fullscreen ? "" : undefined}
          data-unread={unread > 0 ? unread : undefined}
        >
          {children}
        </div>
      </ChatContext.Provider>
    );
  });
