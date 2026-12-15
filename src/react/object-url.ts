/** Revokes a preview object URL where the browser supports it; a no-op elsewhere (SSR, jsdom). */
export function revokeObjectUrl(url?: string): void {
  if (url && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
    URL.revokeObjectURL(url);
  }
}
