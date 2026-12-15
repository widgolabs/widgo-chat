import { act, cleanup, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { createChat } from "../../src/core/chat";
import { ChatWidget } from "../../src/react/chat-widget";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

const q = (sel: string) => document.querySelector(sel);

function widget(
  notice: ComponentProps<typeof ChatWidget>["notice"],
  empty?: ComponentProps<typeof ChatWidget>["empty"],
) {
  const chat = createChat({ adapter: controlled().adapter });
  const view = render(<ChatWidget chat={chat} notice={notice} empty={empty} />);
  act(() => chat.open());
  return { chat, ...view };
}

describe("caption notice", () => {
  it("renders as the first item of the scrolling content", () => {
    widget({ content: <p>Recorded</p>, variant: "caption" });
    const content = q("[data-widgo-messages-content]");
    const note = q("[data-widgo-notice]");
    expect(note?.getAttribute("role")).toBe("note");
    expect(note?.getAttribute("data-variant")).toBe("caption");
    expect(note?.parentElement).toBe(content);
    expect(content?.firstElementChild).toBe(note);
  });

  it("ignores placement and renders once, inside the list", () => {
    widget({ content: <p>Recorded</p>, variant: "caption", placement: "bottom" });
    expect(document.querySelectorAll("[data-widgo-notice]")).toHaveLength(1);
    expect(q("[data-widgo-notice]")?.closest("[data-widgo-messages]")).toBeTruthy();
  });

  it("renders before the empty state", () => {
    widget({ content: <p>Recorded</p>, variant: "caption" }, <p>Ask anything</p>);
    const content = q("[data-widgo-messages-content]");
    expect(content?.firstElementChild?.getAttribute("data-widgo-notice")).toBe("");
    expect(screen.getByText("Ask anything")).toBeTruthy();
    expect(content?.children[1]?.textContent).toBe("Ask anything");
  });

  it("has no dismiss control by default, and still takes one explicitly", () => {
    widget({ content: <p>Recorded</p>, variant: "caption" });
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
    cleanup();
    widget({ content: <p>Recorded</p>, variant: "caption", dismiss: "text" });
    expect(screen.getByRole("button", { name: "Dismiss" })).toBeTruthy();
  });

  it("composes through Chat.Messages' before slot", async () => {
    const { Chat } = await import("../../src/react/namespace");
    const chat = createChat({ adapter: controlled().adapter });
    render(
      <Chat.Root chat={chat}>
        <Chat.Messages before={<p data-first="">Note</p>} empty={<p>Empty</p>} />
      </Chat.Root>,
    );
    const content = q("[data-widgo-messages-content]");
    expect(content?.firstElementChild?.getAttribute("data-first")).toBe("");
  });
});
