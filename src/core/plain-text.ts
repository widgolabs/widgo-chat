/**
 * A one-line, plain-text rendering of the Markdown subset, for previews outside the panel.
 * Lossy on purpose: it only has to read well, never to round-trip.
 */
export function plainText(md: string): string {
  return (
    md
      // Fence lines, with any language tag.
      .replace(/^\s*```.*$/gm, "")
      // One level of balanced parentheses inside the URL, as in Wikipedia links.
      .replace(/\[([^\]]*)\]\((?:[^()\s]|\([^()\s]*\))*\)/g, "$1")
      // List numbers stop at two digits, so a line that opens with a year keeps it.
      .replace(/^\s*(?:#{1,6}\s+|[-*+]\s+|\d{1,2}[.)]\s+)/gm, "")
      // Only paired markers that hug their text, so `2 * 3` stays literal.
      .replace(/(\*\*?)(?=\S)([^*]*?\S)\1/g, "$2")
      // A bold marker left open, as when a reply was cut short.
      .replace(/\*\*(?=\S)(?![\s\S]*\*\*)/g, "")
      .replace(/`+/g, "")
      .replace(/\s+/g, " ")
      .trim()
  );
}
