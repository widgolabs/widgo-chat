import { ChatWidget } from "@widgo/react";
import { Markdown } from "@widgo/react/markdown";
import "@widgo/react/styles.css";
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { mockAdapter } from "./mock";

// Domain content lives in the host app: the library only provides the `top` slot.
function Notice() {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  return (
    <p role="note" style={{ margin: 0, padding: "8px 12px", fontSize: 13 }}>
      This assistant cannot give medical advice. In an emergency, call your local emergency number.{" "}
      <button type="button" onClick={() => setDismissed(true)}>
        Dismiss
      </button>
    </p>
  );
}

const container = document.getElementById("app");
if (!container) throw new Error("#app is missing");

createRoot(container).render(
  <StrictMode>
    <ChatWidget
      adapter={mockAdapter}
      title="Ask City Hospital"
      suggestions={["What are the visiting hours?", "Where is the pharmacy?"]}
      top={<Notice />}
      components={{ Markdown }}
    />
  </StrictMode>,
);
