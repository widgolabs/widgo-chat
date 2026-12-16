import type { AvatarRenderer } from "@widgo/react";
import { ChatWidget, createChat } from "@widgo/react";
import { Markdown } from "@widgo/react/markdown";
import "@widgo/react/motion.css";
import "@widgo/react/styles.css";
import type { Message } from "@widgo/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// The tools are new subpaths, which the dev server's aliases do not know: import the sources.
import { EmojiButton } from "../../src/emoji";
import { GifButton } from "../../src/gif";
import "../../src/tools.css";
import { VoiceButton } from "../../src/voice";
import { searchGifs, trendingGifs } from "./gifs";
import { mockAdapter } from "./mock";

// Development switches: ?theme=dark|light, ?position=start, ?dir=rtl, ?slow (see mock.ts) and
// one switch per new option (?notice, ?dismiss, ?nv, ?actions, ?avStyle, ?layout, ?sl, ?avatar,
// ?av=img|initials|gradient|mascot, ?avShape, ?attach, ?ts, ?fb, ?fbBg, ?think, ?badge, ?menu,
// ?home, ?surface, ?tools, ?avatarAt, ?fbAnim, ?reply, ?voice, ?bg). Small screens open the
// sheet by default; ?mobile=fullscreen switches it.
const params = new URLSearchParams(location.search);
const theme = params.get("theme");
if (params.get("dir") === "rtl") document.documentElement.dir = "rtl";

const one = (key: string, values: string[], fallback: string): string => {
  const value = params.get(key) ?? "";
  return values.includes(value) ? value : fallback;
};

const avatarChoice = one("av", ["img", "initials", "gradient", "mascot"], "");
const avatar: AvatarRenderer =
  params.get("avatar") === "1" || params.has("avatarAt") ? (
    <span aria-hidden="true">CH</span>
  ) : avatarChoice === "img" ? (
    { src: "/avatar.png", alt: "" }
  ) : avatarChoice === "initials" ? (
    { initials: "WD", color: "#5b6cff" }
  ) : avatarChoice === "gradient" ? (
    { initials: "WD", gradient: ["#7c3aed", "#06b6d4"] }
  ) : avatarChoice === "mascot" ? (
    ({ status }: { status: string }) => (
      <span aria-hidden="true" style={{ fontSize: 16 }}>
        {status === "idle" ? "🙂" : status === "streaming" ? "✍️" : "🤔"}
      </span>
    )
  ) : undefined;

// Action variants keep working through ?av with their old names, or ?avStyle.
const actionVariant = one(
  "avStyle",
  ["flat", "solid", "outline", "ghost"],
  one("av", ["flat", "solid", "outline", "ghost"], "flat"),
) as "flat" | "solid" | "outline" | "ghost";
const feedbackOn = params.get("fb") === "1" || params.has("fbAnim") || params.get("fbBg") === "1";

// Panel backgrounds the host could pass: a colour, a hex pair, or a gradient pair.
const backgrounds: Record<string, string | { light: string; dark: string }> = {
  mint: "#e7f7ef",
  "custom-hex": { light: "#f5efe6", dark: "#201d18" },
  "sunset-gradient": {
    light: "linear-gradient(160deg, #fff1e6, #ffd6e0 45%, #ffe9b8)",
    dark: "linear-gradient(160deg, #2b1a22, #1c1a12)",
  },
};

// A frosted panel needs something busy behind it, or the blur has nothing to show.
if (params.get("surface") === "frosted") {
  document.body.style.background =
    "linear-gradient(135deg, #ffd6e0, #c7e0ff 45%, #d9ffe0 75%, #fff1c7) fixed";
  document.body.style.minHeight = "100vh";
}

const chat = createChat({ adapter: mockAdapter });
// Exposed for the screenshot script and manual poking in the console.
Object.assign(window, { chat });

// The host owns stored conversations; the widget only lists them.
const conversations = [
  {
    id: "visiting",
    title: "Visiting hours",
    preview: "9am to 8pm every day, including weekends",
    updatedAt: Date.now() - 5 * 60_000,
    unread: true,
  },
  {
    id: "pharmacy",
    title: "Pharmacy",
    preview: "Lift B, level 2, open until 10pm",
    updatedAt: Date.now() - 3 * 3_600_000,
  },
  {
    id: "parking",
    title: "Parking",
    preview: "Free for the first hour in the east car park",
    updatedAt: Date.now() - 2 * 86_400_000,
  },
];

const history = (title: string): Message[] => [
  {
    id: "seed-user",
    role: "user",
    content: `Tell me about ${title.toLowerCase()}.`,
    status: "done",
    createdAt: Date.now() - 60_000,
  },
  {
    id: "seed-reply",
    role: "assistant",
    content: `${title}: here is the conversation we saved earlier.`,
    status: "done",
    createdAt: Date.now(),
  },
];

const phone = (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4 4h4l2 5-2.5 1.5a12 12 0 0 0 6 6L15 14l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 2 6a2 2 0 0 1 2-2Z" />
  </svg>
);

const clock = (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

// A proactive greeting, the way a host page would nudge a visitor.
function Greet() {
  return (
    <button
      id="greet"
      type="button"
      onClick={() =>
        chat.push({
          role: "assistant",
          content: "Hi there! **Looking for visiting hours?** I can also help you find a ward.",
        })
      }
    >
      Send a proactive greeting
    </button>
  );
}

const container = document.getElementById("app");
if (!container) throw new Error("#app is missing");

createRoot(container).render(
  <StrictMode>
    <Greet />
    <ChatWidget
      chat={chat}
      title="Ask City Hospital"
      badge={params.get("badge") ?? undefined}
      suggestions={
        params.has("sl")
          ? {
              items: ["What are the visiting hours?", "Where is the pharmacy?"],
              layout: one("sl", ["row", "stack", "bubbles", "tiles"], "row") as
                | "row"
                | "stack"
                | "bubbles"
                | "tiles",
            }
          : ["What are the visiting hours?", "Where is the pharmacy?"]
      }
      components={{ Markdown }}
      theme={theme === "dark" || theme === "light" ? theme : undefined}
      position={params.get("position") === "start" ? "start" : "end"}
      avatar={avatar}
      avatarPlacement={
        one("avatarAt", ["messages", "both"], "header") as "header" | "messages" | "both"
      }
      avatarShape={one("avShape", ["circle", "rounded"], "circle") as "circle" | "rounded"}
      background={backgrounds[params.get("bg") ?? ""] ?? undefined}
      timestamps={params.get("ts") === "1"}
      feedback={
        feedbackOn
          ? {
              animation: one("fbAnim", ["none", "pop", "burst", "bounce"], "pop") as
                | "none"
                | "pop"
                | "burst"
                | "bounce",
              background: params.get("fbBg") === "1",
            }
          : undefined
      }
      replyAnimation={
        params.has("reply")
          ? (one("reply", ["grow", "fade", "blur", "typewriter", "slide", "none"], "grow") as
              | "grow"
              | "fade"
              | "blur"
              | "typewriter"
              | "slide"
              | "none")
          : undefined
      }
      thinking={
        one("think", ["orb", "dots", "shimmer", "bubble"], "orb") as
          | "orb"
          | "dots"
          | "shimmer"
          | "bubble"
      }
      notice={{
        content: (
          <span>
            This assistant cannot give medical advice. In an emergency, call your local emergency
            number.
          </span>
        ),
        placement: one("notice", ["top", "bottom"], "top") as "top" | "bottom",
        dismiss: one(
          "dismiss",
          ["text", "icon", "none"],
          params.get("nv") === "caption" ? "none" : "icon",
        ) as "text" | "icon" | "none",
        variant: one("nv", ["banner", "card", "inline", "caption"], "banner") as
          | "banner"
          | "card"
          | "inline"
          | "caption",
      }}
      actions={{
        placement: one("actions", ["top", "bottom"], "bottom") as "top" | "bottom",
        variant: actionVariant,
        layout: one("layout", ["row", "stack", "bubbles", "tiles"], "row") as
          | "row"
          | "stack"
          | "bubbles"
          | "tiles",
        items: [
          { label: "Call reception", href: "tel:+15550100", icon: phone },
          {
            label: "Opening hours",
            onSelect: (c) => c.send("What are the opening hours?"),
            icon: clock,
          },
        ],
      }}
      attachments={params.get("attach") !== "0"}
      tools={
        params.get("tools") === "1" ? (
          <>
            <EmojiButton />
            <VoiceButton
              variant={
                one("voice", ["simple", "aura", "wave"], "simple") as "simple" | "aura" | "wave"
              }
            />
            <GifButton search={searchGifs} trending={trendingGifs} />
          </>
        ) : undefined
      }
      menu={
        params.get("menu") === "1"
          ? {
              items: [
                { label: "Visitor guide", href: "https://example.com/visit" },
                { label: "Clear chat", onSelect: (c) => c.reset() },
              ],
              newConversation: true,
            }
          : undefined
      }
      home={
        params.get("home") === "1"
          ? {
              title: "Hey there 👋\nHow can we help?",
              subtitle: "Ask about visiting hours, wards or parking.",
              conversations,
              onSelectConversation: (id, c) => {
                const found = conversations.find((item) => item.id === id);
                c.load(history(found?.title ?? id));
              },
            }
          : undefined
      }
      surface={
        one("surface", ["solid", "glow", "frosted"], "solid") as "solid" | "glow" | "frosted"
      }
      mobile={one("mobile", ["fullscreen", "sheet"], "sheet") as "fullscreen" | "sheet"}
    />
  </StrictMode>,
);
