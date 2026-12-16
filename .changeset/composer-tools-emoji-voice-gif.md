---
"@widgo/react": minor
---

Add emoji, voice and GIF tools to the composer, each as its own entry so the core stays small.

- `Chat.Composer` and `ChatWidget` take a `tools` slot, drawn in a `[data-widgo-tools]` row before attach and send.
- `useComposer()` exposes `insert`, `addFiles`, `sendAttachment`, `focus`, `getDraft`, `setDraft` and `disabled`.
- `chat.send` accepts ready-made `Attachment`s beside `File`s. They are never uploaded, are marked `done`, and never reach the adapter as `files`.
- `@widgo/react/emoji`: `EmojiButton` with a searchable, keyboard-driven picker of about 400 built-in emoji and an in-memory recents row.
- `@widgo/react/voice`: `VoiceButton` dictating through the browser's speech-to-text, with interim results and a quiet recording state.
- `@widgo/react/gif`: `GifButton` with a debounced, abortable search that the host backs with its own API key; the library ships no key and calls no GIF API.
- `@widgo/react/tools.css` styles the three tools, with the same card look as the menu and the same frosted treatment.

Budgets: `index` rises from 12 KB to 12.5 KB for the composer API, the tools slot and twelve new labels. The new entries are budgeted at 6 KB (`emoji`), 1.5 KB (`voice`), 2 KB (`gif`) and 2.5 KB (`tools.css`), and `styles.css` stays at 7 KB.
