import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createChat } from "../../src/core/chat";
import type { Message } from "../../src/core/types";
import type { AvatarRenderer } from "../../src/react/avatar";
import { ChatWidget } from "../../src/react/chat-widget";
import { controlled } from "../helpers/controlled-adapter";

afterEach(cleanup);

const q = (sel: string) => document.querySelector(sel);
const qa = (sel: string) => [...document.querySelectorAll(sel)];

const msg = (over: Partial<Message> = {}): Message => ({
  id: "a",
  role: "assistant",
  content: "hello",
  status: "done",
  createdAt: 0,
  ...over,
});

function widget(
  avatar?: AvatarRenderer,
  placement: "header" | "messages" | "both" = "header",
  shape?: "circle" | "rounded",
) {
  const chat = createChat({ adapter: controlled().adapter, initialMessages: [msg()] });
  const view = render(
    <ChatWidget
      chat={chat}
      avatar={avatar as never}
      avatarPlacement={placement}
      avatarShape={shape}
    />,
  );
  act(() => chat.open());
  return { chat, ...view };
}

describe("avatar specs", () => {
  it("draws nothing at all when no avatar is given", () => {
    widget(undefined, "messages");
    expect(q("[data-widgo-avatar]")).toBeNull();
    expect(q("[data-widgo-message-avatar]")).toBeNull();
    expect(qa("[data-widgo-avatar-image]")).toHaveLength(0);
  });

  it("renders an image spec with alt text and a resolved source", () => {
    widget({ src: "https://example.com/face.png", alt: "Support agent" });
    const img = q("[data-widgo-avatar] [data-widgo-avatar-image]");
    expect(img).toBeTruthy();
    expect(img?.getAttribute("src")).toBe("https://example.com/face.png");
    expect(img?.getAttribute("alt")).toBe("Support agent");
  });

  it("treats a decorative image as empty alt", () => {
    widget({ src: "/avatar.webp" }, "messages");
    const img = q("[data-widgo-message-avatar] [data-widgo-avatar-image]");
    expect(img?.getAttribute("alt")).toBe("");
    expect(img).toBeTruthy();
  });

  it("drops an SVG data URI and shows the neutral fallback", () => {
    widget({ src: "data:image/svg+xml,%3Csvg%3E%3C/svg%3E" });
    expect(q("[data-widgo-avatar-image]")).toBeNull();
    expect(q("[data-widgo-avatar] [data-widgo-avatar-fallback]")).toBeTruthy();
  });

  it("accepts only raster data URIs", () => {
    widget({ src: "data:image/png;base64,iVBORw0KGgo=" });
    expect(q("[data-widgo-avatar-image]")?.getAttribute("src")).toMatch(/^data:image\/png/);
  });

  it("renders initials on a solid fill with a contrast-safe ink", () => {
    widget({ initials: "WD", color: "#18181b" });
    const node = q("[data-widgo-avatar-initials]") as HTMLElement;
    expect(node.textContent).toBe("WD");
    expect(node.style.background).toBe("#18181b");
    expect(node.style.color).toBe("#fff");
    cleanup();

    widget({ initials: "WD", color: "#ffffff" });
    const light = q("[data-widgo-avatar-initials]") as HTMLElement;
    expect(light.style.color).toBe("#18181b");
  });

  it("renders initials on a gradient", () => {
    widget({ initials: "WD", gradient: ["#000000", "#111111"] });
    const node = q("[data-widgo-avatar-initials]") as HTMLElement;
    expect(node.style.background).toContain("linear-gradient");
    expect(node.style.color).toBe("#fff");
  });

  it("falls back to the accent pair for a colour it cannot read", () => {
    widget({ initials: "WD", color: "rebeccapurple" });
    const node = q("[data-widgo-avatar-initials]") as HTMLElement;
    expect(node.style.background).toBe("var(--widgo-accent)");
    expect(node.style.color).toBe("var(--widgo-accent-fg)");
  });

  it("marks the shape on both faces", () => {
    widget({ initials: "WD" }, "both", "rounded");
    expect(q("[data-widgo-avatar]")?.getAttribute("data-avatar-shape")).toBe("rounded");
    expect(q("[data-widgo-message-avatar]")?.getAttribute("data-avatar-shape")).toBe("rounded");
  });

  it("renders a spec returned by a render function beside a reply", () => {
    widget(({ status }) => (status === "idle" ? { initials: "AI" } : null), "messages");
    expect(q("[data-widgo-message-avatar]")?.textContent).toBe("AI");
  });

  it("keeps a mascot node working", () => {
    widget(<b>CH</b>, "messages");
    expect(q("[data-widgo-message-avatar]")?.textContent).toBe("CH");
    expect(q("[data-widgo-message-avatar] [data-widgo-avatar-image]")).toBeNull();
  });
});
