import { useEffect, useRef, useState } from "react";
import type { ChatState } from "../core/types";
import { useChatContext } from "./context";
import { useChat } from "./use-chat";

const LABEL_INTERVAL_MS = 1500;

const selectMessages = (s: ChatState) => s.messages;

/** The last message's label while it is thinking, else "". */
const selectLabel = (s: ChatState): string => {
  const last = s.messages[s.messages.length - 1];
  return last?.status === "thinking" ? (last.label ?? "") : "";
};

/** Visually hidden live regions: finished assistant replies, and throttled thinking labels. */
export function Announcer(): React.JSX.Element {
  const { chat } = useChatContext();
  const messages = useChat(chat, selectMessages);
  const label = useChat(chat, selectLabel);
  const [announced, setAnnounced] = useState("");
  const [shownLabel, setShownLabel] = useState("");

  // Status per id as last seen; null until mount so replies already done at mount stay silent.
  const seen = useRef<Map<string, string> | null>(null);
  useEffect(() => {
    const previous = seen.current;
    const next = new Map(messages.map((m) => [m.id, m.status]));
    seen.current = next;
    if (!previous) return;
    for (const m of messages) {
      if (m.role === "assistant" && m.status === "done" && previous.get(m.id) !== "done") {
        setAnnounced(m.content);
      }
    }
  }, [messages]);

  const lastShown = useRef(Number.NEGATIVE_INFINITY);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    clearTimeout(timer.current);
    // Clearing is never throttled: nothing is read out for an empty region.
    if (label === "") {
      setShownLabel("");
      return;
    }
    const show = () => {
      lastShown.current = Date.now();
      setShownLabel(label);
    };
    const wait = lastShown.current + LABEL_INTERVAL_MS - Date.now();
    if (wait <= 0) show();
    else timer.current = setTimeout(show, wait);
  }, [label]);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <>
      <div data-widgo-sr="" aria-live="polite" aria-atomic="true">
        {announced}
      </div>
      <div data-widgo-sr="" role="status">
        {shownLabel}
      </div>
    </>
  );
}
