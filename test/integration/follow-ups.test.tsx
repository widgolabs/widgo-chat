import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import type { Message } from "../../src/core/types";
import { ChatWidget } from "../../src/react/chat-widget";
import type { SuggestionsOptions } from "../../src/react/suggestions";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

const q = (sel: string) => document.querySelector(sel);
const qa = (sel: string) => [...document.querySelectorAll(sel)];

type WidgetExtras = {
  suggestions?: string[] | SuggestionsOptions;
  initialMessages?: Message[];
};

function widget(props: WidgetExtras = {}) {
  const ctl = controlled();
  const chat = createChat({
    adapter: ctl.adapter,
    initialMessages: props.initialMessages,
    schedule: (flush) => flush(),
  });
  const view = render(<ChatWidget chat={chat} suggestions={props.suggestions} />);
  act(() => chat.open());
  return { chat, ...ctl, ...view };
}

/** Sends a message and finishes its reply, optionally with follow-up suggestions. */
async function answer(
  ctl: ReturnType<typeof controlled>,
  chat: ReturnType<typeof createChat>,
  text: string,
  items?: string[],
) {
  act(() => chat.send(text));
  await act(async () => {
    ctl.emit("Here is the answer.");
    if (items) ctl.emit({ type: "suggestions", items });
    ctl.end();
  });
}

describe("follow-up suggestions", () => {
  it("shows the latest settled reply's suggestions above the composer, outside the bubble", async () => {
    const { chat, emit, end } = widget();
    act(() => chat.send("visiting hours?"));
    await act(async () => {
      emit("Nine to eight.");
      emit({ type: "suggestions", items: ["Is parking free?", "Can children visit?"] });
      end();
    });
    expect(q("[data-widgo-suggestion]")?.closest("[data-widgo-message]")).toBeNull();
    expect(q("[data-widgo-suggestions]")?.closest("[data-widgo-message]")).toBeNull();
    expect(qa("[data-widgo-suggestion]").map((b) => b.textContent)).toEqual([
      "Is parking free?",
      "Can children visit?",
    ]);
    for (const b of qa("[data-widgo-suggestion]")) expect(b.getAttribute("type")).toBe("button");
  });

  it("keeps the widget up when a reply's suggestions contain non-strings", async () => {
    const { chat, emit, end } = widget();
    act(() => chat.send("visiting hours?"));
    await act(async () => {
      emit("Nine to eight.");
      emit({
        type: "suggestions",
        items: ["Is parking free?", { x: 1 }] as unknown as string[],
      });
      end();
    });
    expect(qa("[data-widgo-suggestion]").map((b) => b.textContent)).toEqual(["Is parking free?"]);
  });

  it("stays hidden while the reply is still streaming", async () => {
    const { chat, emit } = widget();
    act(() => chat.send("visiting hours?"));
    await act(async () => {
      emit("Nine to eight.");
      emit({ type: "suggestions", items: ["Is parking free?"] });
    });
    expect(q("[data-widgo-suggestions]")).toBeNull();
  });

  it("clears as soon as the user sends anything", async () => {
    const { chat, emit, end } = widget();
    act(() => chat.send("visiting hours?"));
    await act(async () => {
      emit("Nine to eight.");
      emit({ type: "suggestions", items: ["Is parking free?"] });
      end();
    });
    expect(q("[data-widgo-suggestions]")).toBeTruthy();
    act(() => chat.send("And parking?"));
    expect(q("[data-widgo-suggestions]")).toBeNull();
  });

  it("sends the suggestion text on click", async () => {
    const { chat, emit, end } = widget();
    act(() => chat.send("visiting hours?"));
    await act(async () => {
      emit("Nine to eight.");
      emit({ type: "suggestions", items: ["Is parking free?"] });
      end();
    });
    const send = vi.spyOn(chat, "send");
    fireEvent.click(screen.getByRole("button", { name: "Is parking free?" }));
    expect(send).toHaveBeenLastCalledWith("Is parking free?");
  });

  it("takes the suggestions prop's layout, and a row when it is not an object", async () => {
    const bubbles = widget({
      suggestions: { items: ["What are the visiting hours?"], layout: "bubbles" },
    });
    await answer(bubbles, bubbles.chat, "visiting hours?", ["Is parking free?"]);
    expect(q("[data-widgo-suggestions]")?.getAttribute("data-layout")).toBe("bubbles");
    expect(qa("[data-widgo-suggestion]").map((b) => b.textContent)).toEqual(["Is parking free?"]);
    cleanup();

    const row = widget({ suggestions: ["What are the visiting hours?"] });
    await answer(row, row.chat, "visiting hours?", ["Is parking free?"]);
    expect(q("[data-widgo-suggestions]")?.hasAttribute("data-layout")).toBe(false);
    expect(qa("[data-widgo-suggestion]").map((b) => b.textContent)).toEqual(["Is parking free?"]);
  });

  it("shows the latest reply's suggestions only", () => {
    const older: Message = {
      id: "older",
      role: "assistant",
      content: "Pick a topic",
      status: "done",
      createdAt: 0,
      suggestions: ["Track an order"],
    };
    const latest: Message = {
      id: "latest",
      role: "assistant",
      content: "Anything else?",
      status: "done",
      createdAt: 0,
      suggestions: ["Yes please"],
    };
    widget({ initialMessages: [older, latest] });
    expect(qa("[data-widgo-suggestion]").map((b) => b.textContent)).toEqual(["Yes please"]);
  });

  it("shows nothing, and no starter fallback, when the latest reply has none", () => {
    const older: Message = {
      id: "older",
      role: "assistant",
      content: "Pick a topic",
      status: "done",
      createdAt: 0,
      suggestions: ["Track an order"],
    };
    const latest: Message = {
      id: "latest",
      role: "assistant",
      content: "All done.",
      status: "done",
      createdAt: 0,
    };
    widget({ initialMessages: [older, latest], suggestions: ["What are the visiting hours?"] });
    expect(q("[data-widgo-suggestions]")).toBeNull();
  });
});
