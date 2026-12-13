import { ChatWidget, createChat } from "@widgo/react";
import { Markdown } from "@widgo/react/markdown";
import "@widgo/react/styles.css";
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { mockAdapter } from "./mock";

// Development switches: ?theme=dark|light, ?position=start, ?dir=rtl, ?slow (see mock.ts).
const params = new URLSearchParams(location.search);
const theme = params.get("theme");
if (params.get("dir") === "rtl") document.documentElement.dir = "rtl";

const chat = createChat({ adapter: mockAdapter });
// Exposed for the screenshot script and manual poking in the console.
Object.assign(window, { chat });

// A quiet text button in the widget's type, rather than the OS default.
const quiet = {
  padding: 0,
  border: 0,
  background: "none",
  font: "inherit",
  fontWeight: 500,
  color: "inherit",
  textDecoration: "underline",
  textUnderlineOffset: 3,
  cursor: "pointer",
} as const;

// Domain content lives in the host app: the library only provides the `top` slot.
function Notice() {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  return (
    <p role="note" style={{ display: "flex", gap: 12, alignItems: "baseline", margin: 0 }}>
      <span style={{ flex: 1 }}>
        This assistant cannot give medical advice. In an emergency, call your local emergency
        number.
      </span>
      <button type="button" style={quiet} onClick={() => setDismissed(true)}>
        Dismiss
      </button>
    </p>
  );
}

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
      suggestions={["What are the visiting hours?", "Where is the pharmacy?"]}
      top={<Notice />}
      components={{ Markdown }}
      theme={theme === "dark" || theme === "light" ? theme : undefined}
      position={params.get("position") === "start" ? "start" : "end"}
    />
  </StrictMode>,
);
