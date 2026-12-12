const ALLOWED = new Set(["https:", "http:", "mailto:", "tel:"]);

/** Returns `href` if its scheme is allowlisted, otherwise null. Relative URLs are rejected. */
export function safeUrl(href: string): string | null {
  try {
    // The URL parser strips tabs, newlines and case, so "java\tscript:" cannot sneak through.
    return ALLOWED.has(new URL(href).protocol) ? href : null;
  } catch {
    return null;
  }
}
