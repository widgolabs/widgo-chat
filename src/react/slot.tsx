import { cloneElement, isValidElement, type ReactElement, type ReactNode, type Ref } from "react";

type AnyProps = Record<string, unknown>;

function setRef<T>(ref: Ref<T> | undefined, node: T | null): void {
  if (typeof ref === "function") ref(node);
  else if (ref) (ref as { current: T | null }).current = node;
}

export function composeRefs<T>(...refs: (Ref<T> | undefined)[]): (node: T | null) => void {
  return (node) => {
    for (const r of refs) setRef(r, node);
  };
}

function mergeProps(slot: AnyProps, child: AnyProps): AnyProps {
  const merged: AnyProps = { ...slot, ...child };
  for (const key of Object.keys(slot)) {
    const a = slot[key];
    const b = child[key];
    if (/^on[A-Z]/.test(key) && typeof a === "function" && typeof b === "function") {
      merged[key] = (event: { defaultPrevented?: boolean }) => {
        b(event);
        if (!event?.defaultPrevented) a(event);
      };
    } else if (key === "className") {
      merged[key] = [a, b].filter(Boolean).join(" ") || undefined;
    } else if (key === "style" && a && b) {
      merged[key] = { ...(a as object), ...(b as object) };
    }
  }
  return merged;
}

/** Renders its single child with the slot's props merged in; the engine behind `asChild`. */
export function Slot({
  children,
  ref,
  ...props
}: { children?: ReactNode; ref?: Ref<HTMLElement> } & AnyProps): ReactElement | null {
  if (!isValidElement(children)) return null;
  const child = children as ReactElement<AnyProps> & { ref?: Ref<HTMLElement> };
  // React 19 keeps the ref in props; React 18 keeps it on the element.
  const childRef = (child.props.ref as Ref<HTMLElement> | undefined) ?? child.ref;
  return cloneElement(child, {
    ...mergeProps(props, child.props),
    ref: composeRefs(ref, childRef),
  } as AnyProps);
}
