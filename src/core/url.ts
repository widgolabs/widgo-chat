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

/** Like `safeUrl`, but also allows `blob:` previews created in the browser. */
export function safeImageUrl(href: string): string | null {
  try {
    const protocol = new URL(href).protocol;
    return protocol === "blob:" || ALLOWED.has(protocol) ? href : null;
  } catch {
    return null;
  }
}

// SVG data URIs can carry script; only raster payloads are safe for an avatar image.
const RASTER_DATA = /^data:image\/(?:png|jpeg|webp|gif)(?:[;,]|$)/i;

/**
 * An avatar source: allowlisted or relative HTTP(S), `blob:`, or a raster data URI. Every
 * data URI that is not raster (notably `data:image/svg+xml`) is refused.
 */
export function safeAvatarSrc(src: string): string | null {
  if (src.trim() === "") return null;
  if (RASTER_DATA.test(src)) return src;
  if (/^\s*data:/i.test(src)) return null;
  try {
    const protocol = new URL(src, "https://widgo.invalid").protocol;
    return protocol === "http:" || protocol === "https:" || protocol === "blob:" ? src : null;
  } catch {
    return null;
  }
}
