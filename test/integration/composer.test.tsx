import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import { Composer } from "../../src/react/composer";
import { Root } from "../../src/react/root";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

function setup() {
  const ctl = controlled();
  const chat = createChat({ adapter: ctl.adapter, schedule: (f) => f() });
  const send = vi.spyOn(chat, "send");
  const stop = vi.spyOn(chat, "stop");
  const view = render(
    <Root chat={chat}>
      <Composer data-testid="form" />
    </Root>,
  );
  const input = screen.getByRole("textbox") as HTMLTextAreaElement;
  return { chat, send, stop, input, user: userEvent.setup(), ...ctl, ...view };
}

describe("Composer", () => {
  it("renders the form, textarea and send button with labels", () => {
    const { input, container } = setup();
    expect(container.querySelector("form[data-widgo-composer]")).toBeTruthy();
    expect(input.hasAttribute("data-widgo-input")).toBe(true);
    expect(input.getAttribute("aria-label")).toBe("Type a message…");
    expect(input.getAttribute("placeholder")).toBe("Type a message…");
    expect(input.getAttribute("rows")).toBe("1");
    const button = screen.getByRole("button", { name: "Send" });
    expect(button.hasAttribute("data-widgo-send")).toBe(true);
    expect(button.getAttribute("type")).toBe("submit");
  });

  it("forwards its ref and rest props", () => {
    const chat = createChat({ adapter: controlled().adapter });
    const ref = { current: null as HTMLFormElement | null };
    render(
      <Root chat={chat}>
        <Composer ref={ref} data-testid="form" />
      </Root>,
    );
    expect(ref.current).toBe(screen.getByTestId("form"));
  });

  it("puts the photo button in the tools row when the composer has tools", () => {
    render(
      <Root chat={createChat({ adapter: controlled().adapter })}>
        <Composer
          attachments
          tools={<button type="button" data-widgo-emoji-trigger="" aria-label="Add emoji" />}
        />
      </Root>,
    );
    const tools = document.querySelector("[data-widgo-tools]") as HTMLElement;
    const attach = document.querySelector("[data-widgo-attach]") as HTMLElement;
    expect(tools.contains(attach)).toBe(true);
    // Last in the row, so the tool triggers keep their familiar order.
    expect(tools.lastElementChild).toBe(attach);
    expect(document.querySelector("form > [data-widgo-attach]")).toBeNull();
  });

  it("keeps the photo button beside the input without tools", () => {
    render(
      <Root chat={createChat({ adapter: controlled().adapter })}>
        <Composer attachments />
      </Root>,
    );
    const attach = document.querySelector("[data-widgo-attach]");
    expect(attach?.parentElement?.tagName).toBe("FORM");
    expect(document.querySelector("[data-widgo-tools]")).toBeNull();
  });

  it("sends on Enter and clears the input", async () => {
    const { user, input, send } = setup();
    await user.type(input, "hi{Enter}");
    expect(send).toHaveBeenCalledExactlyOnceWith("hi");
    expect(input.value).toBe("");
  });

  it("sends when the send button is clicked", async () => {
    const { user, input, send } = setup();
    await user.type(input, "hello");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(send).toHaveBeenCalledExactlyOnceWith("hello");
    expect(input.value).toBe("");
  });

  it("inserts a newline on Shift+Enter without sending", async () => {
    const { user, input, send } = setup();
    await user.type(input, "a{Shift>}{Enter}{/Shift}b");
    expect(send).not.toHaveBeenCalled();
    expect(input.value).toBe("a\nb");
  });

  it("ignores Enter while composing", () => {
    const { input, send } = setup();
    fireEvent.change(input, { target: { value: "にほん" } });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(send).not.toHaveBeenCalled();
    expect(input.value).toBe("にほん");
  });

  it("sends once for two rapid Enters in the same tick", () => {
    const { input, send } = setup();
    fireEvent.change(input, { target: { value: "hi" } });
    fireEvent.keyDown(input, { key: "Enter" });
    // Simulates a second submit before the textarea was cleared.
    input.value = "hi";
    fireEvent.keyDown(input, { key: "Enter" });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("keeps the draft when a submit is ignored because the chat is busy", async () => {
    const { chat, input, user } = setup();
    act(() => chat.send("first"));
    await user.type(input, "second{Enter}");
    expect(chat.getState().messages.filter((m) => m.role === "user")).toHaveLength(1);
    expect(input.value).toBe("second");
  });

  it("sends the draft without surrounding whitespace", () => {
    const { input, send } = setup();
    fireEvent.change(input, { target: { value: "  hi there \n" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(send).toHaveBeenCalledExactlyOnceWith("hi there");
  });

  it("does not send whitespace-only input", async () => {
    const { user, input, send } = setup();
    await user.type(input, "   {Enter}");
    expect(send).not.toHaveBeenCalled();
  });

  it("becomes Stop while busy and clicking it calls stop", async () => {
    const { chat, stop, send, user } = setup();
    act(() => chat.send("hi"));
    send.mockClear();
    const button = screen.getByRole("button", { name: "Stop" });
    expect(button.getAttribute("type")).toBe("button");
    await user.click(button);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Send" }).getAttribute("type")).toBe("submit");
  });

  it("uses the JS auto-grow fallback only without field-sizing support", () => {
    const grow = (supported: boolean) => {
      vi.stubGlobal("CSS", { supports: () => supported });
      const { input } = setup();
      Object.defineProperty(input, "scrollHeight", { value: 90, configurable: true });
      fireEvent.input(input, { target: { value: "x\ny\nz" } });
      const height = input.style.height;
      cleanup();
      return height;
    };
    try {
      expect(grow(false)).toBe("90px");
      expect(grow(true)).toBe("");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
