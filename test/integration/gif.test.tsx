import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createChat } from "../../src/core/chat";
import { type Gif, GifButton } from "../../src/gif";
import { Composer } from "../../src/react/composer";
import { Root } from "../../src/react/root";
import { controlled } from "../helpers/controlled-adapter";

const GIFS: Gif[] = [
  { id: "1", url: "https://cdn.example/one.gif", alt: "party" },
  { id: "2", url: "https://cdn.example/two.gif" },
  { id: "3", url: "http://cdn.example/plain.gif" },
  { id: "4", url: "data:image/gif;base64,R0lGOD" },
  { id: "5", url: "/gifs/local.gif", alt: "local" },
];

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function setup(options: { trending?: Gif[]; label?: string; noTrending?: boolean } = {}) {
  const chat = createChat({ adapter: controlled().adapter, schedule: (f) => f() });
  const search = vi.fn(async (_query: string, _opts: { signal: AbortSignal }) => GIFS);
  const trending = vi.fn(async (_opts: { signal: AbortSignal }) => options.trending ?? GIFS);
  render(
    <Root chat={chat}>
      <Composer
        tools={
          <GifButton
            search={search}
            trending={options.noTrending ? undefined : trending}
            label={options.label}
          />
        }
      />
    </Root>,
  );
  const trigger = screen.getByRole("button", { name: options.label ?? "Add a GIF" });
  return { chat, search, trending, trigger };
}

const flush = async () => {
  await act(async () => {});
};

async function open(trigger: HTMLElement) {
  fireEvent.click(trigger);
  await act(async () => {
    vi.advanceTimersByTime(300);
  });
  await flush();
}

const dialog = () => screen.getByRole("dialog", { name: "Add a GIF" });
const items = () => [...dialog().querySelectorAll("[data-widgo-gif-item]")];

describe("GifButton", () => {
  it("is a dialog trigger named from the labels", () => {
    const { trigger } = setup();
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.textContent).toBe("GIF");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("debounces the first request by 300ms and shows skeletons meanwhile", async () => {
    const { trigger, trending } = setup();
    fireEvent.click(trigger);
    expect(dialog().querySelectorAll("[data-widgo-gif-skeleton]")).toHaveLength(6);
    expect(trending).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(299);
    });
    expect(trending).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    await flush();
    expect(trending).toHaveBeenCalledTimes(1);
    expect(dialog().querySelectorAll("[data-widgo-gif-skeleton]")).toHaveLength(0);
  });

  it("searches after a pause and aborts the request in flight", async () => {
    const { trigger, search, trending } = setup();
    await open(trigger);
    const searchInput = screen.getByRole("searchbox", { name: "Search GIFs" });
    fireEvent.change(searchInput, { target: { value: "cat" } });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    await flush();
    expect(search).toHaveBeenCalledTimes(1);
    expect(search.mock.calls[0]?.[0]).toBe("cat");
    expect(trending.mock.calls[0]?.[0].signal.aborted).toBe(true);
    expect(search.mock.calls[0]?.[1].signal.aborted).toBe(false);
  });

  it("waits for the latest query only", async () => {
    const { trigger, search } = setup();
    await open(trigger);
    const searchInput = screen.getByRole("searchbox", { name: "Search GIFs" });
    fireEvent.change(searchInput, { target: { value: "c" } });
    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    fireEvent.change(searchInput, { target: { value: "cat" } });
    await act(async () => {
      vi.advanceTimersByTime(299);
    });
    expect(search).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    await flush();
    expect(search).toHaveBeenCalledTimes(1);
    expect(search.mock.calls[0]?.[0]).toBe("cat");
  });

  it("ignores a response that lands after its request was aborted", async () => {
    let resolve: (value: Gif[]) => void = () => {};
    const chat = createChat({ adapter: controlled().adapter });
    const search = vi.fn(
      () =>
        new Promise<Gif[]>((r) => {
          resolve = r;
        }),
    );
    render(
      <Root chat={chat}>
        <Composer tools={<GifButton search={search} />} />
      </Root>,
    );
    const trigger = screen.getByRole("button", { name: "Add a GIF" });
    fireEvent.click(trigger);
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    const searchInput = screen.getByRole("searchbox", { name: "Search GIFs" });
    fireEvent.change(searchInput, { target: { value: "cat" } });
    await act(async () => {
      resolve(GIFS);
    });
    await flush();
    expect(items()).toHaveLength(0);
    expect(dialog().querySelectorAll("[data-widgo-gif-skeleton]")).toHaveLength(6);
  });

  it("drops every GIF whose URL is not https or same-origin", async () => {
    const { trigger } = setup();
    await open(trigger);
    const names = items().map((b) => b.getAttribute("aria-label"));
    expect(names).toEqual(["party", "GIF", "local"]);
    const srcs = items().map((b) => b.querySelector("img")?.getAttribute("src"));
    expect(srcs).toEqual([
      "https://cdn.example/one.gif",
      "https://cdn.example/two.gif",
      "http://localhost:3000/gifs/local.gif",
    ]);
    for (const img of dialog().querySelectorAll("img")) {
      expect(img.getAttribute("loading")).toBe("lazy");
    }
  });

  it("picks a GIF into a message with a ready-made attachment", async () => {
    const { chat, trigger } = setup();
    await open(trigger);
    fireEvent.click(items()[0] as HTMLElement);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    const message = chat.getState().messages[0];
    expect(message?.attachments).toEqual([
      {
        id: "1",
        name: "party",
        type: "image/gif",
        size: 0,
        url: "https://cdn.example/one.gif",
        status: "done",
      },
    ]);
  });

  it("names an unnamed GIF", async () => {
    const { chat, trigger } = setup();
    await open(trigger);
    fireEvent.click(items()[1] as HTMLElement);
    expect(chat.getState().messages[0]?.attachments?.[0]?.name).toBe("GIF");
  });

  it("shows the empty state", async () => {
    const chat = createChat({ adapter: controlled().adapter });
    render(
      <Root chat={chat}>
        <Composer tools={<GifButton search={async () => []} />} />
      </Root>,
    );
    await open(screen.getByRole("button", { name: "Add a GIF" }));
    expect(dialog().querySelector("[data-widgo-gif-empty]")?.textContent).toBe("No GIFs found");
  });

  it("shows the error state", async () => {
    const chat = createChat({ adapter: controlled().adapter });
    render(
      <Root chat={chat}>
        <Composer
          tools={
            <GifButton
              search={async () => {
                throw new Error("nope");
              }}
            />
          }
        />
      </Root>,
    );
    await open(screen.getByRole("button", { name: "Add a GIF" }));
    expect(dialog().querySelector("[data-widgo-gif-error]")?.textContent).toBe(
      "Couldn't load GIFs",
    );
  });

  it("moves through the grid with arrows", async () => {
    const { trigger } = setup();
    await open(trigger);
    const searchInput = screen.getByRole("searchbox", { name: "Search GIFs" });
    fireEvent.keyDown(searchInput, { key: "ArrowDown" });
    expect(document.activeElement).toBe(items()[0]);
    fireEvent.keyDown(items()[0] as HTMLElement, { key: "ArrowRight" });
    expect(document.activeElement).toBe(items()[1]);
    fireEvent.keyDown(items()[1] as HTMLElement, { key: "ArrowDown" });
    expect(document.activeElement).toBe(items()[2]);
    fireEvent.keyDown(items()[2] as HTMLElement, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(items()[1]);
    fireEvent.keyDown(items()[1] as HTMLElement, { key: "End" });
    expect(document.activeElement).toBe(items()[2]);
    fireEvent.keyDown(items()[2] as HTMLElement, { key: "Home" });
    expect(document.activeElement).toBe(items()[0]);
  });

  it("closes on Escape, keeps the panel's handler out, and returns focus", async () => {
    const chat = createChat({ adapter: controlled().adapter });
    const parentKeyDown = vi.fn();
    render(
      <Root chat={chat}>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: probes that the panel's handler never sees the event */}
        <div onKeyDown={parentKeyDown}>
          <Composer tools={<GifButton search={async () => GIFS} />} />
        </div>
      </Root>,
    );
    const trigger = screen.getByRole("button", { name: "Add a GIF" });
    await open(trigger);
    fireEvent.keyDown(screen.getByRole("searchbox", { name: "Search GIFs" }), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(parentKeyDown).not.toHaveBeenCalled();
  });

  it("never submits the composer on Enter in the search field", async () => {
    const { trigger, search } = setup({ noTrending: true });
    await open(trigger);
    const searchInput = screen.getByRole("searchbox", { name: "Search GIFs" });
    const submit = vi.fn();
    searchInput.closest("form")?.addEventListener("submit", submit);
    fireEvent.keyDown(searchInput, { key: "Enter" });
    expect(submit).not.toHaveBeenCalled();
    expect(search).toHaveBeenCalledTimes(1);
  });

  it("closes on Tab and on an outside pointerdown", async () => {
    const { trigger } = setup();
    await open(trigger);
    fireEvent.keyDown(screen.getByRole("searchbox", { name: "Search GIFs" }), { key: "Tab" });
    expect(screen.queryByRole("dialog")).toBeNull();

    await open(trigger);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("searches with an empty query when there is no trending callback", async () => {
    const { trigger, search } = setup({ noTrending: true });
    await open(trigger);
    expect(search).toHaveBeenCalledWith("", expect.anything());
  });

  it("keeps a custom label", () => {
    setup({ label: "Find a GIF" });
    expect(screen.getByRole("button", { name: "Find a GIF" })).toBeTruthy();
  });
});
