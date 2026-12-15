---
"@widgo/react": minor
---

Reply avatars, verdict animations, two dictation styles and custom panel backgrounds.

- `avatarPlacement?: "header" | "messages" | "both"` moves the same `avatar` node beside replies, as a 28px face in a 36px gutter under the last assistant bubble of each run. The render function also receives `{ message }` there. `Chat.MessageAvatar` exposes the part.
- `feedback` takes `animation?: "none" | "pop" | "burst" | "bounce"` (default `pop`); the pressed icon fills and animates only when a verdict is set. The choice is `data-feedback-animation` on the root.
- `VoiceButton` takes `variant?: "simple" | "aura" | "wave"`: a composer-wide aura with a stop button, or a 24-bar `getUserMedia` + `AnalyserNode` waveform with cancel and confirm. `voice` rises from 1.5 KB to 3 KB for those two styles; it is still its own entry and the core never imports it.
- `background?: string | { light: string; dark: string }` writes `--widgo-panel-bg-light` and `--widgo-panel-bg-dark` through React's `style` object, never a stylesheet. `--widgo-panel-bg` resolves them per theme, and gradients use `data-panel-bg="image"` with theme rules because `light-dark()` cannot hold an image. The host owns the text contrast on its background.
- `glow` now drifts a soft haze behind the composer and up into the panel; `frosted` blurs and saturates more, and frosts the header and composer.
- With `tools`, the photo button joins the tools row at 32px with the same hover and press; without tools it keeps its place.
- Fixes: a pressed verdict no longer loses its accent fill to the shared hover tint, and a chosen reply option keeps `--widgo-accent-fg` when it is disabled history. Stacked suggestions and actions centre their labels and icons.
- Labels: `voiceCancel`, `voiceConfirm`.

Budgets: `index` rises from 12.5 KB to 13 KB and `styles.css` from 7.25 KB to 7.75 KB, to fit the reply avatar, like animations and custom panel backgrounds the owner asked for.
