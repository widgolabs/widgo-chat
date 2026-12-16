import { type KeyboardEvent, type MouseEvent, useEffect, useId, useRef, useState } from "react";
import { useChatContext, useComposer } from "../react/context";
import { EMOJI, EMOJI_CATEGORIES, type Emoji, pushRecent, searchEmoji } from "./data";

export type EmojiButtonProps = {
  className?: string;
  /** Overrides the accessible name; defaults to `labels.emoji`. */
  label?: string;
};

const COLUMNS = 7;

// Module scope, not component state: the composer unmounts while the home view is shown, and
// the recents should survive that. They stay in memory only.
let recents: string[] = [];

const nameOf = (emoji: string): string => EMOJI.find((e) => e.emoji === emoji)?.name ?? emoji;

/** A smiley button in the composer's `tools` slot, with a searchable, keyboard-driven picker. */
export function EmojiButton({ className, label }: EmojiButtonProps): React.JSX.Element {
  const { labels } = useChatContext();
  const composer = useComposer();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(0);
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<string[]>(recents);
  const anchor = useRef<HTMLDivElement | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const search = useRef<HTMLInputElement | null>(null);
  const grid = useRef<HTMLElement | null>(null);
  const id = useId();

  const items: Emoji[] = query ? searchEmoji(query) : EMOJI.filter((e) => e.category === category);
  const at = Math.min(active, Math.max(0, items.length - 1));

  const close = (focusTrigger: boolean): void => {
    setOpen(false);
    setQuery("");
    setActive(0);
    if (focusTrigger) trigger.current?.focus();
  };

  const pick = (emoji: string, closeAfter: boolean): void => {
    composer.insert(emoji);
    recents = pushRecent(recents, emoji);
    setRecent(recents);
    if (closeAfter) close(true);
  };

  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    // A pointerdown anywhere else dismisses without stealing the click.
    const outside = (e: Event) => {
      if (!anchor.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  const onGridKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const last = items.length - 1;
    if (last < 0) return;
    let next = -1;
    if (e.key === "ArrowRight") next = at === last ? 0 : at + 1;
    else if (e.key === "ArrowLeft") next = at <= 0 ? last : at - 1;
    else if (e.key === "ArrowDown") next = Math.min(last, at + COLUMNS);
    else if (e.key === "ArrowUp") next = Math.max(0, at - COLUMNS);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    if (next < 0) return;
    e.preventDefault();
    setActive(next);
    grid.current?.querySelectorAll<HTMLButtonElement>("[data-widgo-emoji-item]")[next]?.focus();
  };

  const onSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === "Enter") {
      // Inside the composer's form: never let Enter submit the draft.
      e.preventDefault();
      const first = items[0];
      if (first) pick(first.emoji, true);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      grid.current?.querySelector<HTMLElement>("[data-widgo-emoji-item]")?.focus();
    }
  };

  const onPopoverKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === "Escape") {
      // The panel closes on Esc too; the picker owns this one.
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === "Tab") {
      close(false);
    }
  };

  const item = (emoji: string, i: number | null) => (
    <button
      key={emoji}
      type="button"
      data-widgo-emoji-item=""
      aria-label={nameOf(emoji)}
      tabIndex={i === null ? undefined : i === at ? 0 : -1}
      onClick={(e: MouseEvent<HTMLButtonElement>) => pick(emoji, e.shiftKey)}
    >
      {emoji}
    </button>
  );

  return (
    <div className={className} data-widgo-emoji="" ref={anchor}>
      <button
        ref={trigger}
        type="button"
        data-widgo-emoji-trigger=""
        aria-label={label ?? labels.emoji}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01" />
        </svg>
      </button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-label={labels.emoji}
          data-widgo-emoji-popover=""
          onKeyDown={onPopoverKeyDown}
        >
          <input
            ref={search}
            type="search"
            data-widgo-emoji-search=""
            aria-label={labels.emojiSearch}
            placeholder={labels.emojiSearch}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onSearchKeyDown}
          />
          <div role="tablist" aria-label={labels.emoji} data-widgo-emoji-tabs="">
            {EMOJI_CATEGORIES.map((name, i) => (
              <button
                key={name}
                type="button"
                role="tab"
                id={`${id}-${i}`}
                data-widgo-emoji-tab=""
                aria-selected={category === i}
                onClick={() => {
                  setCategory(i);
                  setQuery("");
                  setActive(0);
                }}
              >
                {name}
              </button>
            ))}
          </div>
          {recent.length > 0 && !query && (
            <section data-widgo-emoji-recents="" aria-label={labels.recent}>
              {recent.map((emoji) => item(emoji, null))}
            </section>
          )}
          <section
            ref={grid}
            role="tabpanel"
            id={`${id}-grid`}
            aria-labelledby={`${id}-${category}`}
            data-widgo-emoji-grid=""
            onKeyDown={onGridKeyDown}
          >
            {items.map((entry, i) => item(entry.emoji, i))}
          </section>
        </div>
      )}
    </div>
  );
}
