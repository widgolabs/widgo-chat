import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { createChat } from "../../src/core/chat";
import { ChatWidget } from "../../src/react/chat-widget";
import { Notice, NoticeDismiss } from "../../src/react/notice";
import { Root } from "../../src/react/root";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

const q = (sel: string) => document.querySelector(sel);
const follows = (a: Element | null, b: Element | null) =>
  Boolean(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

function widget(notice: ComponentProps<typeof ChatWidget>["notice"]) {
  const chat = createChat({ adapter: controlled().adapter });
  const view = render(<ChatWidget chat={chat} notice={notice} />);
  act(() => chat.open());
  return { chat, ...view };
}

describe("Notice", () => {
  it("renders a note with its variant, below the header by default", () => {
    widget({ content: <p>N</p>, variant: "card" });
    const note = q("[data-widgo-notice]");
    expect(note?.getAttribute("role")).toBe("note");
    expect(note?.getAttribute("data-variant")).toBe("card");
    expect(follows(q("[data-widgo-header]"), note as Element)).toBe(true);
    expect(follows(note as Element, q("[data-widgo-messages]"))).toBe(true);
  });

  it("places at the bottom after the bottom slot and above the composer", () => {
    widget({ content: <p>N</p>, placement: "bottom" });
    const note = q("[data-widgo-notice]");
    expect(follows(q("[data-widgo-messages]"), note as Element)).toBe(true);
    expect(follows(note as Element, q("[data-widgo-composer]"))).toBe(true);
  });

  it("dismisses with an icon named by labels.dismiss and focuses the composer", () => {
    widget({ content: <p>N</p> });
    const button = screen.getByRole("button", { name: "Dismiss" });
    expect(button.querySelector("svg")).toBeTruthy();
    expect(button.textContent).toBe("");
    fireEvent.click(button);
    expect(q("[data-widgo-notice]")).toBeNull();
    expect(document.activeElement).toBe(q("[data-widgo-input]"));
  });

  it("dismisses with a text button using the given label", () => {
    widget({ content: <p>N</p>, dismiss: "text", dismissLabel: "Got it" });
    const button = screen.getByRole("button", { name: "Got it" });
    expect(button.textContent).toBe("Got it");
    expect(button.querySelector("svg")).toBeNull();
  });

  it("renders no dismiss control with dismiss none", () => {
    widget({ content: <p>N</p>, dismiss: "none" });
    expect(q("[data-widgo-notice]")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
  });

  it("composes from parts, hiding after the dismiss part runs", () => {
    const chat = createChat({ adapter: controlled().adapter });
    render(
      <Root chat={chat}>
        <Notice variant="inline">
          Read this
          <NoticeDismiss asChild>
            <button type="button">Hide</button>
          </NoticeDismiss>
        </Notice>
      </Root>,
    );
    expect(q("[data-widgo-notice]")?.getAttribute("data-variant")).toBe("inline");
    fireEvent.click(screen.getByRole("button", { name: "Hide" }));
    expect(q("[data-widgo-notice]")).toBeNull();
  });
});
