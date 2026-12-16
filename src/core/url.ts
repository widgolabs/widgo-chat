const ALLOWED = new Set(["https:", "http:", "mailto:", "tel:"]);
const IMAGES = new Set(["https:", "http:", "blob:"]);

/**
 * Returns the normalised `href` if its scheme is allowlisted, otherwise null. Relative URLs
 * are rejected. The parsed form is returned so the value rendered is the one that was checked.
 */
export function safeUrl(href: string): string | null {
  try {
    // The URL parser strips tabs, newlines and case, so "java\tscript:" cannot sneak through.
    const url = new URL(href);
    return ALLOWED.has(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/** Like `safeUrl`, but for an image source: only `http:`, `https:` and `blob:` previews. */
export function safeImageUrl(href: string): string | null {
  try {
    const url = new URL(href);
    return IMAGES.has(url.protocol) ? href : null;
  } catch {
    return null;
  }
}

// SVG data URIs can carry script; only bare raster payloads are safe for an avatar image.
// The comma is required so extra media-type tokens (`;svg+xml`, `;charset=…`) cannot ride along.
const RASTER_DATA = /^data:image\/(?:png|jpeg|webp|gif)(?:;base64)?,/i;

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
