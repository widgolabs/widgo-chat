// biome-ignore-all lint/suspicious/noArrayIndexKey: the text is re-parsed per delta and only ever appends, so indices are the stable identity.
import type { ReactNode } from "react";
import { safeUrl } from "../core/url";
import { parse } from "./parse";

/**
 * Renders a safe Markdown subset as React elements. Never parses HTML.
 * Unterminated `**`, `` ` `` and fences are closed implicitly so streaming text renders stable.
 */
export function Markdown({ text }: { text: string }): React.JSX.Element {
  // Text is re-parsed on every streamed delta, so block and item indices are the stable keys:
  // a growing string only appends, it never reorders earlier blocks.
  const nodes = parse(text).map((block, index) => {
    if (block.kind === "code") {
      return (
        <pre key={index}>
          <code>{block.text}</code>
        </pre>
      );
    }
    if (block.kind === "list") {
      const items = block.items.map((item, at) => <li key={at}>{inline(item)}</li>);
      return block.ordered ? <ol key={index}>{items}</ol> : <ul key={index}>{items}</ul>;
    }
    return <p key={index}>{inline(block.text)}</p>;
  });
  return <div data-widgo-md="">{nodes}</div>;
}

/** Longest link destination scanned; bounds the work an unbalanced `(` can cause. */
const MAX_URL = 2048;

/** Index of the `)` matching the `(` at `open`, counting nested pairs. Destinations hold no whitespace. */
function matchingParen(text: string, open: number): number {
  let depth = 0;
  const limit = Math.min(text.length, open + MAX_URL);
  for (let i = open; i < limit; i++) {
    const code = text.charCodeAt(i);
    // Stopping at `[` (invalid in a bare URL) also keeps the total scan linear: each run ends at the next link start.
    if (code <= 32 || code === 91) return -1;
    if (code === 40) depth++;
    else if (code === 41 && --depth === 0) return i;
  }
  return -1;
}

/** Single pass over inline text. Nested inline markup is rendered as literal text. */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let plain = "";
  let key = 0;
  const flush = (): void => {
    if (plain) out.push(plain);
    plain = "";
  };
  // Cached `]` position: a failed search is never repeated, and a hit serves every `[` before it.
  let close = -2;
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    if (char === "\n") {
      flush();
      out.push(<br key={key++} />);
      i++;
    } else if (char === "*" && text[i + 1] === "*") {
      const end = text.indexOf("**", i + 2);
      const body = text.slice(i + 2, end < 0 ? undefined : end);
      if (!body) {
        plain += "**";
        i += 2;
      } else {
        flush();
        out.push(<strong key={key++}>{body}</strong>);
        i = end < 0 ? text.length : end + 2;
      }
    } else if (char === "*") {
      // Unlike `**`, a single `*` is common in prose (`2 * 3`): it opens emphasis only when
      // followed by non-whitespace and closed later, so a stray one never swallows the rest.
      const end = /\S/.test(text[i + 1] ?? "") ? text.indexOf("*", i + 1) : -1;
      if (end < 0) {
        plain += "*";
        i++;
      } else {
        flush();
        out.push(<em key={key++}>{text.slice(i + 1, end)}</em>);
        i = end + 1;
      }
    } else if (char === "`") {
      const end = text.indexOf("`", i + 1);
      const body = text.slice(i + 1, end < 0 ? undefined : end);
      if (!body) {
        plain += "`";
        i++;
      } else {
        flush();
        out.push(<code key={key++}>{body}</code>);
        i = end < 0 ? text.length : end + 1;
      }
    } else if (char === "[") {
      if (close !== -1 && close <= i) close = text.indexOf("]", i + 1);
      const end = close < 0 || text[close + 1] !== "(" ? -1 : matchingParen(text, close + 1);
      if (end < 0) {
        plain += "[";
        i++;
      } else {
        const label = text.slice(i + 1, close);
        const href = safeUrl(text.slice(close + 2, end));
        flush();
        out.push(
          href ? (
            <a key={key++} href={href} target="_blank" rel="noopener noreferrer">
              {label}
            </a>
          ) : (
            label
          ),
        );
        i = end + 1;
      }
    } else {
      plain += char;
      i++;
    }
  }
  flush();
  return out;
}
