import { act } from "@testing-library/react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import type { Message } from "../../src/core/types";
import { Markdown } from "../../src/markdown/index";
import { ChatWidget } from "../../src/react/chat-widget";
import { controlled } from "../helpers/controlled-adapter";

const roots: { unmount(): void }[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

const history: Message[] = [
  { id: "u1", role: "user", content: "Hours?", status: "done", createdAt: 0 },
  {
    id: "a1",
    role: "assistant",
    content: "We open at **9**.\n\n- Mon\n- Tue\n\nSee [hours](https://example.com/hours).",
    status: "done",
    createdAt: 0,
  },
];

/** Renders on the "server", hydrates the markup on the client, and returns what React reported. */
async function hydrate(app: () => ReactNode) {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const recoverable = vi.fn();
  const container = document.createElement("div");
  container.innerHTML = renderToString(app());
  document.body.append(container);
  const root = await act(async () =>
    hydrateRoot(container, app(), { onRecoverableError: recoverable }),
  );
  roots.push(root);
  await act(async () => {});
  return { container, error, recoverable };
}

describe("server rendering", () => {
  it("hydrates an empty ChatWidget with Markdown and suggestions without errors", async () => {
    const { container, error, recoverable } = await hydrate(() => (
      <ChatWidget
        adapter={controlled().adapter}
        title="Support"
        components={{ Markdown }}
        suggestions={["Pricing", "Hours"]}
        top={<p>Replies can be wrong.</p>}
        theme="dark"
      />
    ));
    expect(container.querySelectorAll("[data-widgo-suggestion]")).toHaveLength(2);
    expect(container.querySelector("[data-widgo-root]")?.getAttribute("data-theme")).toBe("dark");
    expect(error).not.toHaveBeenCalled();
    expect(recoverable).not.toHaveBeenCalled();
  });

  it("hydrates a ChatWidget with Markdown history without errors", async () => {
    const adapter = controlled().adapter;
    const markup = renderToString(
      <ChatWidget
        chat={createChat({ adapter, initialMessages: history })}
        components={{ Markdown }}
      />,
    );
    expect(markup).toContain("<strong>9</strong>");
    expect(markup).toContain('href="https://example.com/hours"');
    const { container, error, recoverable } = await hydrate(() => (
      <ChatWidget
        chat={createChat({ adapter, initialMessages: history })}
        components={{ Markdown }}
        suggestions={["Pricing"]}
      />
    ));
    expect(container.querySelector("[data-widgo-messages] strong")?.textContent).toBe("9");
    expect(error).not.toHaveBeenCalled();
    expect(recoverable).not.toHaveBeenCalled();
  });
});
