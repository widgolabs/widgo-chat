import { act, cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import type { ChatAdapter } from "../../src/core/types";
import { ChatWidget } from "../../src/react/chat-widget";
import { Message } from "../../src/react/message";
import { Root } from "../../src/react/root";
import { controlled } from "../helpers/controlled-adapter";

const q = (sel: string) => document.querySelector(sel);
const qa = (sel: string) => [...document.querySelectorAll(sel)];

const file = (name: string, type = "image/png", body = "xx") => new File([body], name, { type });

let urls = 0;
const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };

beforeEach(() => {
  urls = 0;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => `blob:test-${++urls}`),
  });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
});

afterEach(() => {
  cleanup();
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: original.create });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: original.revoke });
});

function widget(attachments: ComponentProps<typeof ChatWidget>["attachments"]) {
  const calls: unknown[] = [];
  const adapter: ChatAdapter = {
    // biome-ignore lint/correctness/useYield: this adapter never streams
    async *send(req) {
      calls.push(structuredClone(req));
    },
  };
  const chat = createChat({ adapter, schedule: (f) => f() });
  const view = render(<ChatWidget chat={chat} attachments={attachments} />);
  act(() => chat.open());
  const input = screen.getByRole("textbox") as HTMLTextAreaElement;
  const fileInput = q("input[type=file]") as HTMLInputElement | null;
  return { chat, calls, input, fileInput, ...view };
}

function add(input: HTMLInputElement | null, files: File[]) {
  if (!input) throw new Error("no file input");
  fireEvent.change(input, { target: { files } });
}

describe("attachments", () => {
  it("keeps the chat open when the file picker is cancelled", () => {
    const { chat, fileInput } = widget(true);
    if (!fileInput) throw new Error("no file input");
    // Browsers fire a bubbling `cancel` at the input when the picker is dismissed.
    const cancel = createEvent("cancel", fileInput, { bubbles: true, cancelable: true });
    fireEvent(fileInput, cancel);
    expect(chat.getState().open).toBe(true);
    expect(cancel.defaultPrevented).toBe(false);
  });

  it("renders nothing extra when disabled", () => {
    widget(undefined);
    expect(screen.queryByRole("button", { name: "Attach photo" })).toBeNull();
    expect(q("input[type=file]")).toBeNull();
    expect(q("[data-widgo-attachments-preview]")).toBeNull();
  });

  it("enables a labelled clip button and a hidden multiple image input", () => {
    const { fileInput } = widget(true);
    expect(screen.getByRole("button", { name: "Attach photo" })).toBeTruthy();
    expect(fileInput?.hidden).toBe(true);
    expect(fileInput?.multiple).toBe(true);
    expect(fileInput?.accept).toBe("image/*");
  });

  it("shows a thumbnail per chosen image with a labelled remove button", () => {
    const { fileInput } = widget(true);
    add(fileInput, [file("one.png"), file("two.png")]);
    const preview = q("[data-widgo-attachments-preview]");
    expect(preview?.tagName).toBe("UL");
    expect(preview?.children).toHaveLength(2);
    expect(qa("[data-widgo-attachments-preview] img").map((i) => i.getAttribute("src"))).toEqual([
      "blob:test-1",
      "blob:test-2",
    ]);
    for (const i of qa("[data-widgo-attachments-preview] img")) {
      expect(i.getAttribute("alt")).toBe("");
    }
    expect(screen.getByRole("button", { name: "Remove one.png" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove two.png" })).toBeTruthy();
  });

  it("removes a file and revokes its object URL", () => {
    const { fileInput } = widget(true);
    add(fileInput, [file("one.png")]);
    fireEvent.click(screen.getByRole("button", { name: "Remove one.png" }));
    expect(q("[data-widgo-attachments-preview]")).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test-1");
  });

  it("respects max and ignores files outside accept", () => {
    const { fileInput } = widget({ accept: "image/*", max: 2 });
    add(fileInput, [file("a.png"), file("b.png"), file("c.png"), file("notes.txt", "text/plain")]);
    expect(qa("[data-widgo-attachments-preview] li")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Remove notes.txt" })).toBeNull();
  });

  it("sends files to the adapter and renders a thumbnail grid on the message", () => {
    const { calls, input, fileInput, chat } = widget(true);
    add(fileInput, [file("one.png"), file("two.png")]);
    fireEvent.change(input, { target: { value: "look" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(calls[0]).toMatchObject({ files: [{ name: "one.png" }, { name: "two.png" }] });
    const message = q('[data-widgo-message][data-role="user"]');
    const list = message?.querySelector("[data-widgo-attachments]");
    expect(list?.getAttribute("role")).toBe("list");
    expect(list?.querySelectorAll("img")).toHaveLength(2);
    // A sent photo is content, so it is named; the composer previews are named by their remove buttons.
    expect([...(list?.querySelectorAll("img") ?? [])].map((i) => i.getAttribute("alt"))).toEqual([
      "one.png",
      "two.png",
    ]);
    expect(q("[data-widgo-attachments-preview]")).toBeNull();
    expect(chat.getState().messages[0]?.attachments).toHaveLength(2);
  });

  it("allows sending with files and no text", () => {
    const { calls, fileInput } = widget(true);
    add(fileInput, [file("one.png")]);
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ files: [{ name: "one.png" }] });
  });

  it("renders a name and size chip for non-images and unsafe URLs", () => {
    const chat = createChat({ adapter: controlled().adapter });
    render(
      <Root chat={chat}>
        <Message
          message={{
            id: "u",
            role: "user",
            content: "",
            status: "done",
            createdAt: 0,
            attachments: [
              { id: "1", name: "notes.txt", type: "text/plain", size: 2048 },
              { id: "2", name: "evil.png", type: "image/png", size: 1, url: "javascript:x" },
            ],
          }}
        />
      </Root>,
    );
    const items = qa("[data-widgo-attachments] li");
    expect(items).toHaveLength(2);
    expect(items[0]?.textContent).toContain("notes.txt");
    expect(items[1]?.textContent).toContain("evil.png");
    expect(qa("[data-widgo-attachments] img")).toHaveLength(0);
  });

  it("renders a safe host url as an image", () => {
    const chat = createChat({ adapter: controlled().adapter });
    render(
      <Root chat={chat}>
        <Message
          message={{
            id: "u",
            role: "user",
            content: "",
            status: "done",
            createdAt: 0,
            attachments: [
              { id: "1", name: "photo.png", type: "image/png", size: 1, url: "https://x.y/a.png" },
            ],
          }}
        />
      </Root>,
    );
    expect(q("[data-widgo-attachments] img")?.getAttribute("src")).toBe("https://x.y/a.png");
  });
});
