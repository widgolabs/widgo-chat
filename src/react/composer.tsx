import {
  type FormHTMLAttributes,
  type ForwardRefExoticComponent,
  forwardRef,
  type KeyboardEvent,
  type RefAttributes,
  useRef,
} from "react";
import type { ChatState } from "../core/types";
import { useChatContext } from "./context";
import { useChat } from "./use-chat";

export type ComposerProps = Omit<FormHTMLAttributes<HTMLFormElement>, "children">;

const selectBusy = (s: ChatState) =>
  s.status === "submitted" || s.status === "thinking" || s.status === "streaming";

const supportsFieldSizing = (): boolean =>
  typeof CSS !== "undefined" && typeof CSS.supports === "function"
    ? CSS.supports("field-sizing", "content")
    : false;

function grow(el: HTMLTextAreaElement): void {
  if (supportsFieldSizing()) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

export const Composer: ForwardRefExoticComponent<ComposerProps & RefAttributes<HTMLFormElement>> =
  forwardRef<HTMLFormElement, ComposerProps>(function Composer({ onSubmit, ...rest }, ref) {
    const { chat, labels } = useChatContext();
    const busy = useChat(chat, selectBusy);
    const input = useRef<HTMLTextAreaElement | null>(null);
    // Closes the window between a submit and React re-rendering the busy state.
    const locked = useRef(false);

    const submit = () => {
      const el = input.current;
      if (!el || locked.current || selectBusy(chat.getState())) return;
      const text = el.value.trim();
      if (text === "") return;
      locked.current = true;
      queueMicrotask(() => {
        locked.current = false;
      });
      chat.send(text);
      el.value = "";
      grow(el);
    };

    const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
      // keyCode 229 is Safari's Enter that confirms an IME candidate, reported after compositionend.
      if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      submit();
    };

    return (
      <form
        {...rest}
        ref={ref}
        data-widgo-composer=""
        onSubmit={(e) => {
          onSubmit?.(e);
          if (e.defaultPrevented) return;
          e.preventDefault();
          submit();
        }}
      >
        <textarea
          ref={input}
          data-widgo-input=""
          rows={1}
          aria-label={labels.placeholder}
          placeholder={labels.placeholder}
          onKeyDown={onKeyDown}
          onInput={(e) => grow(e.currentTarget)}
        />
        <button
          type={busy ? "button" : "submit"}
          data-widgo-send=""
          aria-label={busy ? labels.stop : labels.send}
          onClick={busy ? () => chat.stop() : undefined}
        >
          {busy ? (
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor">
              <rect x="6" y="6" width="12" height="12" rx="2.5" />
            </svg>
          ) : (
            // Stroked like the header icons, not a filled block arrow.
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
            </svg>
          )}
        </button>
      </form>
    );
  });
