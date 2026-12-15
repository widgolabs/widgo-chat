import type { SVGProps } from "react";

/** The shared face of the widget's decorative icons: 24px grids, stroked, never announced. */
const stroke = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": "true",
} as const;

type IconProps = { d: string; size?: number } & SVGProps<SVGSVGElement>;

/** A decorative icon: a single stroked path, sized by `size` (default 20). */
export const Icon = ({ d, size = 20, ...props }: IconProps): React.JSX.Element => (
  // biome-ignore lint/a11y/noSvgWithoutTitle: aria-hidden comes from the shared stroke props
  <svg {...stroke} width={size} height={size} {...props}>
    <path d={d} />
  </svg>
);

const X_PATH = "M18 6 6 18M6 6l12 12";

/** The × shared by close, dismiss and the launcher's close face. */
export const XIcon = (props: { size?: number } & SVGProps<SVGSVGElement>): React.JSX.Element => (
  <Icon d={X_PATH} {...props} />
);
