/** Line-based block parser for the Markdown subset. Framework-free. */
export type Block =
  | { kind: "p"; text: string }
  | { kind: "code"; text: string }
  | { kind: "list"; ordered: boolean; items: string[] };

const FENCE = /^\s*```/;
const BULLET = /^\s*[-*]\s+(.*)$/;
const NUMBER = /^\s*\d+\.\s+(.*)$/;

/** Parses fences, lists and paragraphs. An unterminated fence still yields a code block. */
export function parse(text: string): Block[] {
  const lines = text.split(/\r\n?|\n/);
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (FENCE.test(line)) {
      i++;
      const body: string[] = [];
      while (i < lines.length && !FENCE.test(lines[i])) body.push(lines[i++]);
      i++;
      blocks.push({ kind: "code", text: body.join("\n") });
      continue;
    }
    const bullet = BULLET.exec(line);
    const ordered = !bullet && NUMBER.test(line);
    if (bullet || ordered) {
      const items: string[] = [];
      while (i < lines.length) {
        const match = (ordered ? NUMBER : BULLET).exec(lines[i]);
        if (!match) break;
        items.push(match[1]);
        i++;
      }
      blocks.push({ kind: "list", ordered, items });
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    const body: string[] = [];
    while (i < lines.length) {
      const next = lines[i];
      if (!next.trim() || FENCE.test(next) || BULLET.test(next) || NUMBER.test(next)) break;
      body.push(next);
      i++;
    }
    blocks.push({ kind: "p", text: body.join("\n") });
  }
  return blocks;
}
