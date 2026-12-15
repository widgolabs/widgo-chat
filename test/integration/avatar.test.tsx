import { act, cleanup, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { createChat } from "../../src/core/chat";
import type { Message } from "../../src/core/types";
import { ChatWidget } from "../../src/react/chat-widget";
import { Chat } from "../../src/react/namespace";
import { Root } from "../../src/react/root";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

const msg = (over: Partial<Message>): Message => ({
  id: "a",
  role: "assistant",
  content: "hello",
  status: "done",
  createdAt: 0,
  ...over,
});

function widget(
  avatar: ComponentProps<typeof ChatWidget>["avatar"],
  messages: Message[],
  avatarPlacement?: ComponentProps<typeof ChatWidget>["avatarPlacement"],
) {
  const chat = createChat({ adapter: controlled().adapter, initialMessages: messages });
  const view = render(<ChatWidget chat={chat} avatar={avatar} avatarPlacement={avatarPlacement} />);
  act(() => chat.open());
  return { chat, ...view };
}

const avatars = () => [...document.querySelectorAll("[data-widgo-message-avatar]")];
const bubble = (text: string) =>
  screen.getByText(text).closest("[data-widgo-message]") as HTMLElement;

describe("avatar placement", () => {
  it("keeps the avatar in the header by default", () => {
    widget(<b>CH</b>, [msg({ id: "one", content: "first" })]);
    expect(document.querySelector("[data-widgo-header] [data-widgo-avatar]")).toBeTruthy();
    expect(avatars()).toHaveLength(0);
  });

  it("moves it beside the last assistant bubble of each run", () => {
    widget(
      <b>CH</b>,
      [
        msg({ id: "u", role: "user", content: "question" }),
        msg({ id: "a1", content: "first" }),
        msg({ id: "a2", content: "second" }),
        msg({ id: "u2", role: "user", content: "another" }),
        msg({ id: "a3", content: "third" }),
      ],
      "messages",
    );
    expect(document.querySelector("[data-widgo-header] [data-widgo-avatar]")).toBeNull();
    expect(avatars()).toHaveLength(2);
    // Every reply in a run gets the gutter; only the tail carries the face.
    for (const text of ["first", "second", "third"]) {
      expect(bubble(text).hasAttribute("data-widgo-avatar-group")).toBe(true);
    }
    expect(bubble("first").querySelector("[data-widgo-message-avatar]")).toBeNull();
    expect(bubble("second").querySelector("[data-widgo-message-avatar]")).toBeTruthy();
    expect(bubble("third").querySelector("[data-widgo-message-avatar]")).toBeTruthy();
    expect(bubble("question").hasAttribute("data-widgo-avatar-group")).toBe(false);
  });

  it("leaves messages untouched when the avatar is a render function that draws nothing", () => {
    widget(() => null, [msg({ id: "one", content: "first" })], "messages");
    expect(document.querySelector("[data-widgo-message-avatar]")).toBeNull();
  });

  it("shows it in both places when asked", () => {
    const chat = createChat({
      adapter: controlled().adapter,
      initialMessages: [msg({ id: "one", content: "first" })],
    });
    render(<ChatWidget chat={chat} avatar={<b>CH</b>} avatarPlacement="both" />);
    act(() => chat.open());
    expect(document.querySelector("[data-widgo-header] [data-widgo-avatar]")).toBeTruthy();
    expect(avatars()).toHaveLength(1);
  });

  it("hides the decorative face from assistive tech", () => {
    widget(<b>CH</b>, [msg({ id: "one", content: "first" })], "messages");
    expect(avatars()[0]?.getAttribute("aria-hidden")).toBe("true");
  });

  it("hands a render function the chat status and the message it sits beside", () => {
    const seen: { status: string; message?: string }[] = [];
    const chat = createChat({
      adapter: controlled().adapter,
      initialMessages: [msg({ id: "one", content: "first" })],
      schedule: (f) => f(),
    });
    render(
      <ChatWidget
        chat={chat}
        avatarPlacement="messages"
        avatar={({ status, message }) => {
          seen.push({ status, message: message?.id });
          return <b>{status}</b>;
        }}
      />,
    );
    act(() => chat.open());
    expect(seen.at(-1)).toEqual({ status: "idle", message: "one" });
    expect(avatars()[0]?.textContent).toBe("idle");

    act(() => chat.send("again"));
    expect(seen.at(-1)?.status).toBe("submitted");
    expect(avatars().at(-1)?.textContent).toBe("submitted");
  });

  it("is exposed as a composable part", () => {
    const chat = createChat({ adapter: controlled().adapter });
    render(
      <Root chat={chat} avatar={<b>CH</b>} avatarPlacement="messages">
        <Chat.MessageAvatar message={msg({ id: "one" })} data-testid="manual" />
      </Root>,
    );
    const manual = screen.getByTestId("manual");
    expect(manual.getAttribute("data-widgo-message-avatar")).toBe("");
    expect(manual.getAttribute("aria-hidden")).toBe("true");
    expect(manual.textContent).toBe("CH");
  });
});
