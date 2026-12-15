import {
  type ForwardRefExoticComponent,
  forwardRef,
  type HTMLAttributes,
  type RefAttributes,
} from "react";
import { useChatContext } from "./context";

export type SuggestionsLayout = "row" | "stack" | "bubbles" | "tiles";

export type SuggestionsOptions = {
  items: string[];
  layout?: SuggestionsLayout;
};

export type SuggestionsProps = {
  items: string[];
  layout?: SuggestionsLayout;
} & HTMLAttributes<HTMLDivElement>;

/** Starter replies. The widget shows them only while the conversation is empty. */
export const Suggestions: ForwardRefExoticComponent<
  SuggestionsProps & RefAttributes<HTMLDivElement>
> = forwardRef<HTMLDivElement, SuggestionsProps>(function Suggestions(
  { items, layout, ...rest },
  ref,
) {
  const { chat } = useChatContext();
  if (items.length === 0) return null;
  return (
    // biome-ignore lint/a11y/useSemanticElements: the spec fixes div[role=group]; a fieldset brings default styling
    <div
      role="group"
      {...rest}
      ref={ref}
      data-widgo-suggestions=""
      data-layout={layout}
      tabIndex={rest.tabIndex ?? (layout === "tiles" ? 0 : undefined)}
    >
      {items.map((text) => (
        <button key={text} type="button" data-widgo-suggestion="" onClick={() => chat.send(text)}>
          {text}
        </button>
      ))}
    </div>
  );
});
