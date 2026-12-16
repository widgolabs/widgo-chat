import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { useChatContext, useComposer } from "../react/context";
import { gifSrc } from "./url";

export type Gif = {
  id: string;
  url: string;
  previewUrl?: string;
  width?: number;
  height?: number;
  alt?: string;
};

export type GifButtonProps = {
  /** The host's own GIF search, usually backed by its own API key. */
  search: (query: string, opts: { signal: AbortSignal }) => Promise<Gif[]>;
  /** What to show before a query; omitted, an empty query goes through `search`. */
  trending?: (opts: { signal: AbortSignal }) => Promise<Gif[]>;
  className?: string;
  /** Overrides the accessible name; defaults to `labels.gif`. */
  label?: string;
};

const COLUMNS = 2;
const DEBOUNCE_MS = 300;
const SKELETONS = 6;

/** A "GIF" badge in the composer's `tools` slot; the library never calls a GIF API itself. */
export function GifButton({
  search,
  trending,
  className,
  label,
}: GifButtonProps): React.JSX.Element {
  const { labels } = useChatContext();
  const composer = useComposer();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Gif[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);
  const anchor = useRef<HTMLDivElement | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const searchInput = useRef<HTMLInputElement | null>(null);
  const grid = useRef<HTMLDivElement | null>(null);
  const id = useId();
  // Host callbacks are usually inline, so they must not restart the debounce every render.
  const searchRef = useRef(search);
  searchRef.current = search;
  const trendingRef = useRef(trending);
  trendingRef.current = trending;

  const close = (focusTrigger: boolean): void => {
    setOpen(false);
    setQuery("");
    if (focusTrigger) trigger.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    searchInput.current?.focus();
    const outside = (e: Event) => {
      if (!anchor.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    const run = () => {
      const trend = trendingRef.current;
      const request =
        query.trim() === "" && trend
          ? trend({ signal: controller.signal })
          : searchRef.current(query, { signal: controller.signal });
      request.then(
        (result) => {
          if (controller.signal.aborted) return;
          setItems(result);
          setLoading(false);
          setActive(0);
        },
        () => {
          if (controller.signal.aborted) return;
          setItems([]);
          setLoading(false);
          setFailed(true);
        },
      );
    };
    const timer = setTimeout(run, DEBOUNCE_MS);
    // Typing again aborts the request in flight as well as the pending timer.
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const shown = items.flatMap((gif) => {
    const src = gifSrc(gif.previewUrl ?? gif.url);
    return src === null ? [] : [{ gif, src }];
  });
  const at = Math.min(active, Math.max(0, shown.length - 1));

  const pick = (gif: Gif): void => {
    composer.sendAttachment({
      id: gif.id,
      name: gif.alt ?? "GIF",
      type: "image/gif",
      size: 0,
      url: gif.url,
    });
    close(true);
  };

  const onGridKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const last = shown.length - 1;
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
    grid.current?.querySelectorAll<HTMLButtonElement>("[data-widgo-gif-item]")[next]?.focus();
  };

  const onSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === "Enter") {
      // Inside the composer's form: never let Enter submit the draft.
      e.preventDefault();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      grid.current?.querySelector<HTMLElement>("[data-widgo-gif-item]")?.focus();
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

  return (
    <div className={className} data-widgo-gif="" ref={anchor}>
      <button
        ref={trigger}
        type="button"
        data-widgo-gif-trigger=""
        aria-label={label ?? labels.gif}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <span aria-hidden="true">GIF</span>
      </button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-label={labels.gif}
          data-widgo-gif-popover=""
          onKeyDown={onPopoverKeyDown}
        >
          <input
            ref={searchInput}
            type="search"
            data-widgo-gif-search=""
            aria-label={labels.gifSearch}
            placeholder={labels.gifSearch}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onSearchKeyDown}
          />
          {/* biome-ignore lint/a11y/useSemanticElements: the grid is a plain two-column list of buttons, not a fieldset */}
          <div ref={grid} role="group" data-widgo-gif-grid="" onKeyDown={onGridKeyDown}>
            {loading ? (
              Array.from({ length: SKELETONS }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: skeletons are positional placeholders
                <span key={i} data-widgo-gif-skeleton="" aria-hidden="true" />
              ))
            ) : failed ? (
              <p data-widgo-gif-error="">{labels.gifError}</p>
            ) : shown.length === 0 ? (
              <p data-widgo-gif-empty="">{labels.gifEmpty}</p>
            ) : (
              shown.map(({ gif, src }, i) => (
                <button
                  key={gif.id}
                  type="button"
                  data-widgo-gif-item=""
                  aria-label={gif.alt ?? "GIF"}
                  tabIndex={i === at ? 0 : -1}
                  onClick={() => pick(gif)}
                >
                  <img src={src} alt={gif.alt ?? ""} loading="lazy" />
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
