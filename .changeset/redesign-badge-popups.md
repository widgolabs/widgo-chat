---
"@widgo/react": minor
---

Redesign the default styles (layered surfaces, a filled composer, calmer motion) and add an unread badge on the launcher and message popups for replies that arrive while the panel is closed. `ChatState` gains `unread`, `ChatWidget` gains `popups`, and `Chat.Popups` is a new part. New tokens: `--widgo-surface`, `--widgo-shadow`, `--widgo-launcher` and `--widgo-launcher-fg`; `--widgo-radius` is now 20px. Thinking replies show a morphing orb, a shimmering label that ticks between steps, and a soft streaming caret.
