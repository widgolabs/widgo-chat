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
} from "react";
import type { ChatState } from "../core/types";
import { Announcer } from "./announcer";
import { useChatContext } from "./context";
import { composeRefs } from "./slot";
import { useChat } from "./use-chat";

// No `open`: the store drives the dialog, and an `open` attribute makes `showModal()` throw.
export type PanelProps = Omit<DialogHTMLAttributes<HTMLDialogElement>, "open">;

const selectOpen = (s: ChatState) => s.open;
// Layout timing so the "was focus inside?" check runs before the browser blurs the now-inert panel.
const useIsoLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;
const CLOSE_FALLBACK_MS = 400;

const matches = (query: string): boolean =>
  typeof matchMedia === "function" && matchMedia(query).matches;

// jsdom has no dialog methods; fall back to the attribute so host test suites don't throw.
function showDialog(dialog: HTMLDialogElement, modal: boolean): void {
  const method = modal ? dialog.showModal : dialog.show;
  if (typeof method === "function") method.call(dialog);
  else dialog.setAttribute("open", "");
}

function closeDialog(dialog: HTMLDialogElement): void {
  if (typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
}

const isZero = (duration: string): boolean => !(Number.parseFloat(duration) > 0);

/**
 * The chat window: a `<dialog>` that is always mounted so its scroll position and draft survive.
 * Opening and closing is driven imperatively from the store, never by an `open` prop.
 */
export const Panel: ForwardRefExoticComponent<PanelProps & RefAttributes<HTMLDialogElement>> =
  forwardRef<HTMLDialogElement, PanelProps>(function Panel(
    { onKeyDown, onCancel, children, ...props },
    ref,
  ) {
    // Stripped at runtime too, for untyped callers.
    const { open: _open, ...rest } = props as PanelProps & { open?: boolean };
    const { chat, ids, launcherRef, setFullscreen } = useChatContext();
    const open = useChat(chat, selectOpen);
    const panelRef = useRef<HTMLDialogElement | null>(null);
    const composed = useMemo(() => composeRefs(ref, panelRef), [ref]);
    const [shown, setShown] = useState(false);

    useIsoLayoutEffect(() => {
      const panel = panelRef.current;
      if (!panel) return;
      // Read before inert is applied, which can make the browser blur the focused element.
      const restore = !open && panel.contains(document.activeElement);
      // Set imperatively: React 18 and 19 disagree on how to render an `inert` prop.
      panel.inert = !open;
      const isOpen = panel.hasAttribute("open");
      if (open) {
        // Reopened mid-close: start over so the fullscreen choice is made afresh.
        if (isOpen) closeDialog(panel);
        // Decided once per open; resizing while open never flips the mode.
        const fullscreen = matches("(max-width: 639px)");
        setFullscreen(fullscreen);
        showDialog(panel, fullscreen);
        // A frame later, so CSS sees the closed state first and transitions from it.
        const frame = requestAnimationFrame(() => setShown(true));
        return () => cancelAnimationFrame(frame);
      }

      setShown(false);
      if (!isOpen) return;
      // Works at once for the non-modal panel; a modal one keeps the page inert until close().
      if (restore) launcherRef.current?.focus();

      const finish = () => {
        stop();
        closeDialog(panel);
        // Kept through the close transition so the fullscreen styles don't jump mid-animation.
        setFullscreen(false);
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

    // Not in the open effect above: until `shown` flips, data-state is still "closed" and the
    // panel is visibility:hidden, and browsers refuse to focus a hidden element.
    useEffect(() => {
      // Focusing on touch devices would pop the on-screen keyboard over the panel.
      if (!open || !shown || matches("(pointer: coarse)")) return;
      panelRef.current?.querySelector<HTMLElement>("[data-widgo-input]")?.focus();
    }, [open, shown]);

    return (
      <dialog
        {...rest}
        ref={composed}
        id={ids.panel}
        aria-labelledby={ids.title}
        data-widgo-panel=""
        data-state={open && shown ? "open" : "closed"}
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
      >
        {children}
        <Announcer />
      </dialog>
    );
  });
