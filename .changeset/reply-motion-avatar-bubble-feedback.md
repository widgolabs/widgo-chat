---
"@widgo/react": minor
---

Reply entrances, avatar specs, a bubble typing indicator and quieter verdicts.

- `replyAnimation?: "grow" | "fade" | "blur" | "typewriter" | "slide" | "none"` on `ChatWidget` and `Chat.Root`, exposed as `data-reply-animation`. Default `grow`. Every style lets the bubble grow with the streamed text; nothing reserves its final box. `grow`, `fade`, `blur` and `slide` and the streamed runs live in the new opt-in `@widgo/react/motion.css`; `typewriter` reveals at about 60 characters a second with the existing streaming caret. Markdown replies keep one wrapper and restart its beat instead of being split.
- `thinking="bubble"` puts the three typing dots inside the reply's own bubble: the same `[data-widgo-message]` element keeps its fill and grows as the text replaces the dots.
- `avatar` also takes an `AvatarSpec`: an image `{ src, alt? }` or initials `{ initials, color?, gradient? }`. Image URLs are `https:`, `http:`, relative, `blob:`, or a raster data URI; SVG data URIs are refused. An image failure falls back to a neutral glyph. Initials take a contrast-safe text colour. `avatarShape?: "circle" | "rounded"` defaults to `circle`. Nodes and render functions keep working, and no avatar is drawn when the prop is omitted.
- `feedback` takes `background?: boolean` (default `false`): without it the buttons never paint a circle, in any state, and a verdict reads by the accent colour and filled glyph; the focus ring stays. The thumbs-down is a dedicated mirrored path, not a rotated copy, and both glyphs are nudged to their optical centre.
- Row suggestions are single-line pills sized to their text: whole pills wrap onto the next row, and an over-wide pill ellipsises instead of growing taller.
- New exports: `AvatarSpec`, `AvatarImage`, `AvatarInitials`, `AvatarContent`, `AvatarShape` and `ReplyAnimation`.

Budgets: new `motion.css` entry at 1.5 KB (758 B measured). `styles.css` stays within 7.75 KB (7.67 KB) by moving the feedback keyframes to `motion.css`. `index` rises from 13 KB to 14.5 KB (14.3 KB measured): the previous 13 KB budget had 30 B of headroom, and the streamed-run renderer, typewriter clock and avatar-spec renderer are runtime work no stylesheet can carry.
