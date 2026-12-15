---
"@widgo/react": minor
---

Open the panel as a bottom sheet on small screens by default. `mobile="fullscreen"` keeps the edge-to-edge modal; `sheet` docks the panel to the bottom with a dimmed backdrop and a grab handle.

Both mobile modes are now placed against the visual viewport: `visualViewport` `resize` and `scroll` write the visible height and offset while the panel is open on a coarse pointer, so the header stays at the top and the composer stays above the on-screen keyboard. Opening a small-screen panel pins the page at its scroll offset and restores it on close, which fixes the header being pushed above the visible area on iOS Safari when the host page was already scrolled.
