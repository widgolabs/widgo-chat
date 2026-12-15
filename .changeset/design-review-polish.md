---
"@widgo/react": patch
---

Polish from a design review: a visible empty send button with 5.4:1 contrast, 24px touch targets for the notice dismiss and attachment remove buttons, a 3:1 composer focus ring, tabular times, styled file chips, press feedback on the remaining buttons, and gentler launcher motion. The `styles.css` budget rises from 7 KB to 7.25 KB to fit these accessibility and polish fixes.

Borderless defaults: the header no longer has a tinted band or divider, suggestions, reply options and home rows are filled instead of outlined, and actions gain a `flat` variant that is now the default (`outline` stays available). Action icons line up with their labels.
