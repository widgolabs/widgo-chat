import type { Gif } from "../../src/gif";

// A fake provider for the example: no network, no API key. The files are tiny 1x1 GIFs in
// example/public/gifs, served from the page's own origin.
const gif = (id: string, alt: string): Gif => ({
  id,
  url: new URL(`/gifs/${id}.gif`, location.origin).href,
  alt,
});

const ALL: Gif[] = [
  gif("wave", "waving hand"),
  gif("heart", "heart"),
  gif("star", "star"),
  gif("party", "party popper"),
];

const delay = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });

export async function searchGifs(
  query: string,
  { signal }: { signal: AbortSignal },
): Promise<Gif[]> {
  await delay(250, signal);
  const q = query.trim().toLowerCase();
  return q === "" ? ALL : ALL.filter((item) => item.alt?.includes(q));
}

export async function trendingGifs({ signal }: { signal: AbortSignal }): Promise<Gif[]> {
  await delay(250, signal);
  return ALL;
}
