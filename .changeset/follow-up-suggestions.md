---
"@widgo/react": minor
---

Add follow-up suggestions: the `suggestions` chunk and `push({ suggestions })` set `Message.suggestions` on a reply, and the widget shows the latest settled reply's suggestions in the suggestions area above the composer. They reuse the `suggestions` prop's layout, send their text on click, clear as soon as the reader sends anything, and never fall back to the starter list.
