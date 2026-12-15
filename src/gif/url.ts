import { safeUrl } from "../core/url";

const LOCAL = new Set(["localhost", "127.0.0.1"]);
const SCHEME = /^([a-z][a-z0-9+.-]*):/i;

/**
 * Where a GIF may be shown from: an `https:` URL, or a URL on the page's own origin while that
 * origin is `https` or a local dev server. Data, blob and script URLs are never GIF sources, and
 * a same-origin relative path in the example resolves against `location.origin`.
 */
export function gifSrc(url: string): string | null {
  const scheme = SCHEME.exec(url)?.[1]?.toLowerCase();
  if (scheme && scheme !== "http" && scheme !== "https") return null;
  if (typeof location === "undefined") return scheme === "https" ? url : null;
  if (location.protocol === "https:" || LOCAL.has(location.hostname)) {
    try {
      const resolved = new URL(url, location.origin);
      if (resolved.origin === location.origin) return resolved.href;
    } catch {
      // Not resolvable against the page: fall through to the absolute check.
    }
  }
  const safe = safeUrl(url);
  return safe !== null && new URL(safe).protocol === "https:" ? safe : null;
}
