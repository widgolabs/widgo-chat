import type { ReactNode } from "react";
import { safeUrl } from "../core/url";
import { parse } from "./parse";

/**
 * Renders a safe Markdown subset as React elements. Never parses HTML.
 * Unterminated `**`, `` ` `` and fences are closed implicitly so streaming text renders stable.
 */
export function Markdown({ text }: { text: string }): React.JSX.Element {
  const nodes: ReactNode[] = [];
  // Blocks are regenerated from scratch on every delta, so a per-render sequence is a stable key.
  let key = 0;
  for (const block of parse(text)) {
    if (block.kind === "code") {
      nodes.push(
        <pre key={key++}>
          <code>{block.text}</code>
        </pre>,
      );
    } else if (block.kind === "list") {
      const items: ReactNode[] = [];
      for (const item of block.items) items.push(<li key={key++}>{inline(item)}</li>);
      nodes.push(block.ordered ? <ol key={key++}>{items}</ol> : <ul key={key++}>{items}</ul>);
    } else {
      nodes.push(<p key={key++}>{inline(block.text)}</p>);
    }
  }
  return <div data-widgo-md="">{nodes}</div>;
}

/** Index of the `)` matching the `(` at `open`, counting nested pairs. */
function matchingParen(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) return i;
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
      const end = text.indexOf("*", i + 1);
      const body = text.slice(i + 1, end < 0 ? undefined : end);
      if (!body) {
        plain += "*";
        i++;
      } else {
        flush();
        out.push(<em key={key++}>{body}</em>);
        i = end < 0 ? text.length : end + 1;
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
      const close = text.indexOf("]", i + 1);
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
