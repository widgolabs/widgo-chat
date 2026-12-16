---
"@widgo/react": patch
---

Harden streamed replies and URL handling.

- `fetchSSE` and the store drop malformed `options` and `suggestions` items, so an unexpected backend payload cannot take the widget down.
- The SSE reader accepts CR-only line endings and drops a single event larger than 1 MB instead of buffering it without end.
- A streaming Markdown reply is re-parsed on a beat (at most every 120ms) and once more when it settles, instead of on every delta.
- Links render their parsed URL; attachment images accept only `http:`, `https:` and `blob:`; an avatar data URI must be a bare raster `data:image/(png|jpeg|webp|gif)` with an optional `;base64`.
