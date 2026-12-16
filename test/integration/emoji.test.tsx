import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import { EmojiButton } from "../../src/emoji";
import { Composer } from "../../src/react/composer";
import { Root } from "../../src/react/root";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

function setup() {
  const chat = createChat({ adapter: controlled().adapter, schedule: (f) => f() });
  const parentKeyDown = vi.fn();
  render(
    <Root chat={chat}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: probes that the panel's handler never sees the event */}
      <div onKeyDown={parentKeyDown}>
        <Composer tools={<EmojiButton />} />
      </div>
    </Root>,
  );
  const input = screen.getByRole("textbox", { name: "Type a message…" }) as HTMLTextAreaElement;
  const trigger = screen.getByRole("button", { name: "Add emoji" });
  return { chat, input, trigger, parentKeyDown, user: userEvent.setup() };
}

const dialog = () => screen.getByRole("dialog", { name: "Add emoji" });
const grid = () => dialog().querySelector("[data-widgo-emoji-grid]") as HTMLElement;
const emojiButton = (name: string) => within(grid()).getByRole("button", { name });

describe("EmojiButton", () => {
  it("is a dialog trigger with the expected attributes", () => {
    const { trigger } = setup();
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.hasAttribute("aria-controls")).toBe(false);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens a labelled dialog with a search field and category tabs", async () => {
    const { trigger, user } = setup();
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(trigger.getAttribute("aria-controls")).toBe(dialog().id);
    expect(screen.getByRole("searchbox", { name: "Search emoji" })).toBeTruthy();
    const tabs = within(dialog()).getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual([
      "Smileys",
      "People",
      "Animals",
      "Food",
      "Travel",
      "Activities",
      "Objects",
      "Symbols",
    ]);
    expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
    expect(within(grid()).getAllByRole("button").length).toBe(50);
  });

  it("names each emoji with its own name", async () => {
    const { trigger, user } = setup();
    await user.click(trigger);
    expect(emojiButton("grinning").textContent).toBe("😀");
  });

  it("inserts at the caret and keeps the picker open", async () => {
    const { trigger, input, user } = setup();
    input.value = "ab";
    input.setSelectionRange(1, 1);
    await user.click(trigger);
    await user.click(emojiButton("grinning"));
    expect(input.value).toBe("a😀b");
    expect(input.selectionStart).toBe(3);
    expect(screen.queryByRole("dialog")).not.toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });

  it("closes on a shift-click and returns focus to the trigger", async () => {
    const { trigger, user } = setup();
    await user.click(trigger);
    await user.keyboard("{Shift>}");
    await user.click(emojiButton("grinning"));
    await user.keyboard("{/Shift}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("closes on Escape without letting the panel see it", async () => {
    const { trigger, parentKeyDown, user } = setup();
    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(parentKeyDown).not.toHaveBeenCalled();
  });

  it("moves around the grid with arrows and inserts with Enter", async () => {
    const { trigger, input, user } = setup();
    await user.click(trigger);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(emojiButton("grinning"));
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(emojiButton("big grin"));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(emojiButton("slight smile"));
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(emojiButton("big grin"));
    await user.keyboard("{Enter}");
    expect(input.value).toBe("😃");
    expect(screen.queryByRole("dialog")).not.toBeNull();
  });

  it("wraps at the edges and supports Home and End", async () => {
    const { trigger, user } = setup();
    await user.click(trigger);
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(emojiButton("mask"));
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(emojiButton("mask"));
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(emojiButton("grinning"));
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(emojiButton("grinning"));
  });

  it("filters by name and closes on Enter in the search field", async () => {
    const { trigger, input, user } = setup();
    await user.click(trigger);
    const search = screen.getByRole("searchbox", { name: "Search emoji" });
    await user.type(search, "cat");
    const names = within(grid())
      .getAllByRole("button")
      .map((b) => b.getAttribute("aria-label"));
    expect(names).toContain("cat");
    expect(names).not.toContain("grinning");
    await user.keyboard("{Enter}");
    expect(input.value).toBe("🐱");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does nothing on Enter when the search has no match", async () => {
    const { trigger, input, user } = setup();
    await user.click(trigger);
    await user.type(screen.getByRole("searchbox", { name: "Search emoji" }), "zzzz{Enter}");
    expect(input.value).toBe("");
    expect(screen.queryByRole("dialog")).not.toBeNull();
  });

  it("switches category from the tabs", async () => {
    const { trigger, user } = setup();
    await user.click(trigger);
    await user.click(screen.getByRole("tab", { name: "Animals" }));
    expect(within(grid()).getAllByRole("button")).toHaveLength(50);
    expect(emojiButton("cat")).toBeTruthy();
    expect(within(grid()).queryByRole("button", { name: "grinning" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Animals" }).getAttribute("aria-selected")).toBe("true");
  });

  it("shows the newest picks first in the recents row", async () => {
    const { trigger, user } = setup();
    await user.click(trigger);
    await user.click(emojiButton("grinning"));
    await user.click(emojiButton("joy"));
    const row = dialog().querySelector("[data-widgo-emoji-recents]") as HTMLElement;
    expect(row.getAttribute("aria-label")).toBe("Recent");
    const buttons = within(row).getAllByRole("button");
    expect(buttons[0]?.getAttribute("aria-label")).toBe("joy");
    expect(buttons[1]?.getAttribute("aria-label")).toBe("grinning");
  });

  it("dismisses on a pointerdown outside", async () => {
    const { trigger, user } = setup();
    await user.click(trigger);
    await user.click(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes on Tab and leaves focus to move on", async () => {
    const { trigger, user } = setup();
    await user.click(trigger);
    await user.tab();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).not.toBe(trigger);
  });

  it("keeps a custom label", () => {
    const chat = createChat({ adapter: controlled().adapter });
    render(
      <Root chat={chat}>
        <Composer tools={<EmojiButton label="Pick one" />} />
      </Root>,
    );
    expect(screen.getByRole("button", { name: "Pick one" })).toBeTruthy();
  });
});
