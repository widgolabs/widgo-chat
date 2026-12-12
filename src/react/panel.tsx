import {
  type DialogHTMLAttributes,
  type ForwardRefExoticComponent,
  forwardRef,
  type RefAttributes,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  version,
} from "react";
import type { ChatState } from "../core/types";
import { useChatContext } from "./context";
import { composeRefs } from "./slot";
import { useChat } from "./use-chat";

export type PanelProps = DialogHTMLAttributes<HTMLDialogElement>;

const selectOpen = (s: ChatState) => s.open;
// React 18 only renders `inert` from a string; React 19 wants a boolean and treats "" as false.
const INERT = (version.startsWith("18.") ? "" : true) as boolean;
// Layout timing so the "was focus inside?" check runs before the browser blurs the now-inert panel.
const useIsoLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;
const CLOSE_FALLBACK_MS = 400;

const matches = (query: string): boolean =>
  typeof matchMedia === "function" && matchMedia(query).matches;

const isZero = (duration: string): boolean => !(Number.parseFloat(duration) > 0);

/**
 * The chat window: a `<dialog>` that is always mounted so its scroll position and draft survive.
 * Opening and closing is driven imperatively from the store, never by an `open` prop.
 */
export const Panel: ForwardRefExoticComponent<PanelProps & RefAttributes<HTMLDialogElement>> =
  forwardRef<HTMLDialogElement, PanelProps>(function Panel({ onKeyDown, onCancel, ...rest }, ref) {
    const { chat, ids, launcherRef, setFullscreen } = useChatContext();
    const open = useChat(chat, selectOpen);
    const panelRef = useRef<HTMLDialogElement | null>(null);
    const composed = useMemo(() => composeRefs(ref, panelRef), [ref]);
    const [shown, setShown] = useState(false);

    useIsoLayoutEffect(() => {
      const panel = panelRef.current;
      if (!panel) return;
      if (open) {
        // Reopened mid-close: start over so the fullscreen choice is made afresh.
        if (panel.open) panel.close();
        // Decided once per open; resizing while open never flips the mode.
        const fullscreen = matches("(max-width: 639px)");
        setFullscreen(fullscreen);
        if (fullscreen) panel.showModal();
        else panel.show();
        // Focusing on touch devices would pop the on-screen keyboard over the panel.
        if (!matches("(pointer: coarse)")) {
          panel.querySelector<HTMLElement>("[data-widgo-input]")?.focus();
        }
        // A frame later, so CSS sees the closed state first and transitions from it.
        const frame = requestAnimationFrame(() => setShown(true));
        return () => cancelAnimationFrame(frame);
      }

      setShown(false);
      if (!panel.open) return;
      const restore = panel.contains(document.activeElement);
      // Works at once for the non-modal panel; a modal one keeps the page inert until close().
      if (restore) launcherRef.current?.focus();

      const finish = () => {
        stop();
        panel.close();
        const active = document.activeElement;
        // Only if focus has nowhere better to be: don't steal it from wherever the user went since.
        if (restore && (!active || active === document.body || panel.contains(active))) {
          launcherRef.current?.focus();
        }
      };
      const onEnd = (e: Event) => {
        if (e.target === panel) finish();
      };
      const timer = setTimeout(finish, CLOSE_FALLBACK_MS);
      panel.addEventListener("transitionend", onEnd);
      const stop = () => {
        clearTimeout(timer);
        panel.removeEventListener("transitionend", onEnd);
      };
      if (getComputedStyle(panel).transitionDuration.split(",").every(isZero)) finish();
      return stop;
    }, [open, launcherRef, setFullscreen]);

    return (
      <dialog
        {...rest}
        ref={composed}
        id={ids.panel}
        aria-labelledby={ids.title}
        data-widgo-panel=""
        data-state={open && shown ? "open" : "closed"}
        inert={open ? undefined : INERT}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          // The handler sits on the panel, so Esc on the host page never reaches it.
          if (e.defaultPrevented || e.key !== "Escape" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          if (chat.getState().expanded) chat.expand(false);
          else chat.close();
        }}
        onCancel={(e) => {
          onCancel?.(e);
          // The store owns open state; let it drive the close and its transition.
          e.preventDefault();
          chat.close();
        }}
      />
    );
  });
