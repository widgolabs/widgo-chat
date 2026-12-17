---
"@widgo/react": patch
---

Add message tones: a `data` chunk or a pushed message whose `data.tone` is a short lowercase token (`a-z`, `0-9`, `-`, at most 32 characters, starting with a letter) is exposed as `data-widgo-tone="<tone>"` on that reply's `[data-widgo-message]` element, so hosts can style individual replies (an emergency or fallback answer, say) with plain CSS. Any other `data.tone` is stored on `message.data` but never styled, and the library ships no tone styles.

The `index` size budget rises from 14.5 KB to 14.75 KB to fit the tone attribute: the token check, its `typeof` guard and the attribute name cost about 50 B gzipped, and the budget had 21 B of headroom. Dropping the `typeof` guard would let `null` and `true` through as the tones `"null"` and `"true"`.
