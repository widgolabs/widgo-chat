import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import type { Attachment } from "../../src/core/types";
import { Composer } from "../../src/react/composer";
import { useComposer } from "../../src/react/context";
import { Root } from "../../src/react/root";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

const gif: Attachment = {
  id: "g1",
  name: "GIF",
  type: "image/gif",
  size: 0,
  url: "https://example.com/a.gif",
};

function Probe() {
  const composer = useComposer();
  const [draft, setDraft] = useState("");
  return (
    <div data-testid="probe">
      <button type="button" onClick={() => composer.insert("X")}>
        insert
      </button>
      <button type="button" onClick={() => composer.setDraft("draft")}>
        set
      </button>
      <button type="button" onClick={() => composer.focus()}>
        focus
      </button>
      <button type="button" onClick={() => composer.sendAttachment(gif)}>
        gif
      </button>
      <button
        type="button"
        onClick={() => composer.addFiles([new File(["xx"], "a.png", { type: "image/png" })])}
      >
        add
      </button>
      <button type="button" onClick={() => setDraft(composer.getDraft())}>
        read
      </button>
      <output data-testid="draft">{draft}</output>
      <output data-testid="disabled">{String(composer.disabled)}</output>
    </div>
  );
}

function Lonely() {
  const composer = useComposer();
  return (
    <button type="button" onClick={() => composer.insert("x")}>
      lone
    </button>
  );
}

function setup(withTools = true) {
  const ctl = controlled();
  const chat = createChat({ adapter: ctl.adapter, schedule: (f) => f() });
  const send = vi.spyOn(chat, "send");
  render(
    <Root chat={chat}>
      <Composer attachments tools={withTools ? <Probe /> : undefined} />
    </Root>,
  );
  const input = screen.getByRole("textbox") as HTMLTextAreaElement;
  return { chat, send, input, user: userEvent.setup(), ...ctl };
}

describe("useComposer", () => {
  it("renders the tools slot inside the composer, before attach and send", () => {
    const { container } = render(
      <Root chat={createChat({ adapter: controlled().adapter })}>
        <Composer attachments tools={<span data-testid="tool">t</span>} />
      </Root>,
    );
    const tools = container.querySelector("[data-widgo-tools]");
    expect(tools).toBeTruthy();
    expect(tools?.contains(screen.getByTestId("tool"))).toBe(true);
    const form = container.querySelector("form");
    const order = [
      ...(form?.querySelectorAll("[data-widgo-tools], [data-widgo-attach], [data-widgo-send]") ??
        []),
    ].map((el) => el.getAttribute("data-widgo-tools") !== null);
    expect(order).toEqual([true, false, false]);
    expect(form?.querySelector("[data-widgo-tools]")?.nextElementSibling?.tagName).toBe("INPUT");
  });

  it("renders no tools row without the prop", () => {
    const { container } = render(
      <Root chat={createChat({ adapter: controlled().adapter })}>
        <Composer />
      </Root>,
    );
    expect(container.querySelector("[data-widgo-tools]")).toBeNull();
  });

  it("inserts at the caret and restores the caret after the text", async () => {
    const { input, user } = setup();
    input.value = "hello world";
    input.setSelectionRange(5, 5);
    await user.click(screen.getByRole("button", { name: "insert" }));
    expect(input.value).toBe("helloX world");
    expect(input.selectionStart).toBe(6);
    expect(input.selectionEnd).toBe(6);
  });

  it("replaces a selection when inserting", async () => {
    const { input, user } = setup();
    input.value = "hello world";
    input.setSelectionRange(6, 11);
    await user.click(screen.getByRole("button", { name: "insert" }));
    expect(input.value).toBe("hello X");
  });

  it("appends at the end when the caret is unset", async () => {
    const { input, user } = setup();
    input.value = "abc";
    Object.defineProperty(input, "selectionStart", { value: null, configurable: true });
    Object.defineProperty(input, "selectionEnd", { value: null, configurable: true });
    await user.click(screen.getByRole("button", { name: "insert" }));
    expect(input.value).toBe("abcX");
  });

  it("reads and writes the draft", async () => {
    const { input, user } = setup();
    await user.type(input, "hi");
    await user.click(screen.getByRole("button", { name: "read" }));
    expect(screen.getByTestId("draft").textContent).toBe("hi");
    await user.click(screen.getByRole("button", { name: "set" }));
    expect(input.value).toBe("draft");
  });

  it("focuses the textarea", async () => {
    const { input, user } = setup();
    expect(document.activeElement).not.toBe(input);
    await user.click(screen.getByRole("button", { name: "focus" }));
    expect(document.activeElement).toBe(input);
  });

  it("adds files through the composer's own filter", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "add" }));
    expect(document.querySelectorAll("[data-widgo-attachments-preview] li")).toHaveLength(1);
  });

  it("sends a ready-made attachment with the store's attachment path", async () => {
    const { chat, send, user } = setup();
    await user.click(screen.getByRole("button", { name: "gif" }));
    expect(send).toHaveBeenCalledWith("", [gif]);
    const message = chat.getState().messages.find((m) => m.role === "user");
    expect(message?.attachments).toEqual([{ ...gif, status: "done" }]);
  });

  it("does nothing for a ready-made attachment while the chat is busy", async () => {
    const { chat, send, user } = setup();
    act(() => chat.send("first"));
    send.mockClear();
    await user.click(screen.getByRole("button", { name: "gif" }));
    expect(send).not.toHaveBeenCalled();
  });

  it("reports disabled while a reply is in flight", async () => {
    const { chat } = setup();
    expect(screen.getByTestId("disabled").textContent).toBe("false");
    act(() => chat.send("hi"));
    expect(screen.getByTestId("disabled").textContent).toBe("true");
  });

  it("keeps working without a composer mounted", async () => {
    render(
      <Root chat={createChat({ adapter: controlled().adapter })}>
        <Lonely />
      </Root>,
    );
    fireEvent.click(screen.getByRole("button", { name: "lone" }));
    expect(screen.getByRole("button", { name: "lone" })).toBeTruthy();
  });
});
