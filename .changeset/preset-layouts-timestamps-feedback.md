---
"@widgo/react": minor
---

Add opt-in reply presets: a `caption` notice that scrolls with the conversation, `bubbles` and `tiles` layouts for suggestions and actions, timestamps, like/dislike feedback, clickable options inside a reply, `thinking` styles and a title badge. Core gains `Message.options`, `Message.feedback`, `Attachment.status`, the `options` chunk and `chat.rate()`. The `styles.css` budget rises from 5.5 to 7 KB because every new layout and state is drawn in CSS and stays opt-in, so the default widget is unchanged.
