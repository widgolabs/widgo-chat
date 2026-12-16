import type { CSSProperties, ReactElement, ReactNode } from "react";
import type { Message, Status } from "../core/types";
import { safeAvatarSrc } from "../core/url";
import { Icon } from "./icons";

export type AvatarImage = { src: string; alt?: string };

export type AvatarInitials = {
  initials: string;
  color?: string;
  gradient?: [string, string];
};

/** A ready-made avatar: an image, or initials on a solid or gradient fill. */
export type AvatarSpec = AvatarImage | AvatarInitials;

/** A node, a spec, or a render function that returns either. */
export type AvatarContent = ReactNode | AvatarSpec;

export type AvatarRenderer =
  AvatarContent | ((p: { status: Status; message?: Message }) => AvatarContent);

export type AvatarShape = "circle" | "rounded";

// A person silhouette under an image, so a failed source leaves a face rather than a broken icon.
const PERSON = "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0";

const channel = (value: number): number => {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

/** Mean relative luminance of hex stops, or null when a colour is not one we can read. */
function luminance(colors: string[]): number | null {
  const values = colors.map((color) => {
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())?.[1];
    if (!hex) return null;
    const step = hex.length === 3 ? 1 : 2;
    return [0, 1, 2].map((i) => Number.parseInt(hex.slice(i * step, i * step + step), 16));
  });
  if (values.some((v) => v === null)) return null;
  const sum = (values as number[][]).reduce(
    (total, [r, g, b]) => total + 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b),
    0,
  );
  return sum / values.length;
}

/** Elements are objects too, but never carry `src`/`initials` as their own fields. */
export function isAvatarSpec(value: AvatarContent): value is AvatarSpec {
  return typeof value === "object" && value !== null && ("src" in value || "initials" in value);
}

/**
 * Renders whatever the host put in `avatar`: a node passes through untouched, a spec becomes an
 * image over a neutral glyph or initials on their fill. No default face exists.
 */
export function AvatarFace({ content }: { content: AvatarContent }): ReactElement | null {
  if (content === null || content === undefined || content === false || content === "") return null;
  if (!isAvatarSpec(content)) return <>{content}</>;

  if ("src" in content) {
    const src = safeAvatarSrc(content.src);
    return (
      <>
        <span data-widgo-avatar-fallback="" aria-hidden="true">
          <Icon d={PERSON} size={18} strokeWidth={1.5} />
        </span>
        {src ? (
          <img
            data-widgo-avatar-image=""
            src={src}
            alt={content.alt ?? ""}
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        ) : null}
      </>
    );
  }

  const { initials, color, gradient } = content;
  const stops = gradient ?? (color ? [color] : []);
  const mean = stops.length ? luminance(stops) : null;
  const style: CSSProperties =
    mean === null
      ? { background: "var(--widgo-accent)", color: "var(--widgo-accent-fg)" }
      : {
          background: gradient ? `linear-gradient(135deg, ${gradient[0]}, ${gradient[1]})` : color,
          color: mean >= 0.179 ? "#18181b" : "#fff",
        };
  return (
    <span data-widgo-avatar-initials="" style={style}>
      {initials}
    </span>
  );
}
