---
"@widgo/react": minor
---

Add four opt-in variants on top of the preset and its parts. `menu` puts a keyboard-driven header menu before Expand, with host entries and an optional "start new conversation" item that resets the chat. `home` opens the panel on a big greeting with a "Start a conversation" row and a host-owned conversation list; picking one calls the new `chat.load(messages)`, which replaces the conversation and aborts any run. `surface` chooses a `glow` aura or a `frosted` blur, and `mobile="sheet"` docks the small-screen panel below the top edge with a grab handle and a dimmed, tappable backdrop. New parts: `Chat.Menu`, `Chat.MenuTrigger`, `Chat.MenuItem`, `Chat.Home`, `Chat.Conversations` and `Chat.Back`; new labels: `menu`, `newConversation`, `startConversation`, `conversations` and `back`; new token: `--widgo-glow`. Everything is opt-in. Gzip budgets stay at 12 KB for `index` and 7 KB for `styles.css`.
