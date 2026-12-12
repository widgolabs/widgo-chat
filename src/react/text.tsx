import type { ReactNode } from "react";
import { safeUrl } from "../core/url";

const URL_RE = /https?:\/\/[^\s<]+/g;
const TRAILING = /[.,!?;:)>]+$/;

/** Plain text with `http(s)://` URLs turned into links. Never parses HTML. */
export function Text({ text }: { text: string }): React.JSX.Element {
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(URL_RE)) {
    const url = match[0].replace(TRAILING, "");
    const href = safeUrl(url);
    if (!href) continue;
    if (match.index > last) out.push(text.slice(last, match.index));
    out.push(
      <a key={match.index} href={href} target="_blank" rel="noopener noreferrer">
        {url}
      </a>,
    );
    last = match.index + url.length;
  }
  out.push(text.slice(last));
  return <>{out}</>;
}
