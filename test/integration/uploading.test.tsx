import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import { ChatWidget } from "../../src/react/chat-widget";
import { controlled } from "../helpers/controlled-adapter";

const q = (sel: string) => document.querySelector(sel);
const qa = (sel: string) => [...document.querySelectorAll(sel)];

const file = (name = "one.png") => new File(["x"], name, { type: "image/png" });

const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };

beforeEach(() => {
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:upload-test"),
  });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
});

afterEach(() => {
  cleanup();
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: original.create });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: original.revoke });
});

function send() {
  const ctl = controlled();
  const chat = createChat({ adapter: ctl.adapter, schedule: (f) => f() });
  render(<ChatWidget chat={chat} attachments />);
  act(() => chat.open());
  const fileInput = q("input[type=file]") as HTMLInputElement;
  fireEvent.change(fileInput, { target: { files: [file()] } });
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: "look" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  return { chat, ...ctl };
}

const thumbnail = () => q('[data-widgo-message][data-role="user"] [data-widgo-attachment]');

describe("uploading attachments", () => {
  it("dims each thumbnail with a spinner while the reply is in flight", () => {
    send();
    expect(thumbnail()?.getAttribute("data-status")).toBe("uploading");
    expect(q("[data-widgo-upload-overlay]")).toBeTruthy();
    expect(q("[data-widgo-spinner]")).toBeTruthy();
  });

  it("announces Uploading… politely", () => {
    send();
    const line = q("[data-widgo-uploading]");
    expect(line?.textContent).toBe("Uploading…");
    expect(line?.getAttribute("aria-live")).toBe("polite");
  });

  it("settles the thumbnails and removes the overlay at the first chunk", async () => {
    const { emit, end } = send();
    await act(async () => emit("hi"));
    expect(thumbnail()?.getAttribute("data-status")).toBe("done");
    expect(q("[data-widgo-upload-overlay]")).toBeNull();
    expect(q("[data-widgo-uploading]")).toBeNull();
    await act(async () => end());
  });

  it("marks a failed upload with an error mark", async () => {
    const { emit } = send();
    await act(async () => emit(new Error("offline")));
    expect(thumbnail()?.getAttribute("data-status")).toBe("error");
    expect(q("[data-widgo-upload-overlay]")).toBeNull();
    expect(q("[data-widgo-attachment-error]")).toBeTruthy();
    expect(q("[data-widgo-uploading]")).toBeNull();
  });

  it("takes the line from the labels", () => {
    const ctl = controlled();
    const chat = createChat({ adapter: ctl.adapter, schedule: (f) => f() });
    render(<ChatWidget chat={chat} attachments labels={{ uploading: "Enviando…" }} />);
    act(() => chat.open());
    fireEvent.change(q("input[type=file]") as HTMLInputElement, {
      target: { files: [file()] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(screen.getByText("Enviando…")).toBeTruthy();
  });

  it("renders no overlay on a finished attachment", () => {
    const chat = createChat({
      adapter: controlled().adapter,
      initialMessages: [
        {
          id: "u",
          role: "user",
          content: "look",
          status: "done",
          createdAt: 0,
          attachments: [
            { id: "1", name: "one.png", type: "image/png", size: 1, url: "blob:x", status: "done" },
          ],
        },
      ],
    });
    render(<ChatWidget chat={chat} attachments />);
    expect(qa("[data-widgo-upload-overlay]")).toHaveLength(0);
    expect(q("[data-widgo-attachment]")?.getAttribute("data-status")).toBe("done");
  });
});
