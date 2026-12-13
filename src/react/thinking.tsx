import { type ReactElement, useEffect, useState } from "react";

// Comfortably past the CSS exit of a label, which is 240ms.
const EXIT_MS = 300;

/**
 * The status shown before a reply streams: an orb, then the dots or the adapter's label.
 * A new label ticks in while the previous one stays briefly, hidden from screen readers,
 * so CSS can slide it out. Announcing labels is the announcer's job, not this one's.
 */
export function Thinking({ label }: { label?: string }): ReactElement {
  const [shown, setShown] = useState(label);
  const [leaving, setLeaving] = useState<string | undefined>(undefined);
  // Derived during render, so the old label never flashes back for a frame.
  if (label !== shown) {
    setLeaving(shown || undefined);
    setShown(label);
  }

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(undefined), EXIT_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  return (
    <span data-widgo-thinking="">
      <span data-widgo-orb="" aria-hidden="true" />
      {!label && (
        <span data-widgo-typing="" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      )}
      {(label || leaving) && (
        <span data-widgo-ticker="">
          {label && (
            <span key={`in:${label}`} data-widgo-label="">
              {label}
            </span>
          )}
          {leaving && (
            <span key={`out:${leaving}`} data-widgo-label="" data-leaving="" aria-hidden="true">
              {leaving}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
