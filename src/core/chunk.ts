import type { ChatOption } from "./types";

/** Whether the widget can render and send this item as a choice. */
const isChoice = (item: unknown): item is string | ChatOption =>
  typeof item === "string" ||
  (typeof item === "object" &&
    item !== null &&
    typeof (item as ChatOption).label === "string" &&
    ((item as ChatOption).value === undefined || typeof (item as ChatOption).value === "string"));

const isText = (item: unknown): item is string => typeof item === "string";

/**
 * The choices a backend or host supplied, minus the malformed ones. React cannot render an
 * object as a child, so a bad item must be dropped before it reaches the store.
 */
export const choicesOf = (items: unknown): (string | ChatOption)[] =>
  Array.isArray(items) ? items.filter(isChoice) : [];

/** The suggestion strings a backend or host supplied, minus the malformed ones. */
export const textsOf = (items: unknown): string[] =>
  Array.isArray(items) ? items.filter(isText) : [];
