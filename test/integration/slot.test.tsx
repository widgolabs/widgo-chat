import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Slot } from "../../src/react/slot";

afterEach(cleanup);

describe("Slot", () => {
  it("merges props, concatenates className and merges style", () => {
    render(
      <Slot className="a" style={{ color: "red" }} data-x="1">
        <a href="/x" className="b" style={{ margin: 0 }}>
          docs page
        </a>
      </Slot>,
    );
    const el = screen.getByRole("link");
    expect(el.className).toBe("a b");
    expect(el.getAttribute("data-x")).toBe("1");
    expect(el.style.color).toBe("red");
    expect(el.style.margin).toBe("0px");
  });

  it("composes refs", () => {
    const slotRef = createRef<HTMLElement>();
    const childRef = createRef<HTMLAnchorElement>();
    const fnRef = vi.fn();
    render(
      <Slot ref={slotRef}>
        <a href="/x" ref={childRef}>
          docs page
        </a>
      </Slot>,
    );
    render(
      <Slot ref={fnRef}>
        <button type="button">b</button>
      </Slot>,
    );
    const el = screen.getByRole("link");
    expect(slotRef.current).toBe(el);
    expect(childRef.current).toBe(el);
    expect(fnRef).toHaveBeenCalledWith(screen.getByRole("button"));
  });

  it("is a forwardRef component so refs survive on React 18", () => {
    // React 18 drops a `ref` prop on plain function components; forwardRef keeps it.
    expect((Slot as unknown as { $$typeof: symbol }).$$typeof).toBe(
      Symbol.for("react.forward_ref"),
    );
  });

  it("keeps the composed ref stable across re-renders", () => {
    const fnRef = vi.fn();
    const { rerender } = render(
      <Slot ref={fnRef}>
        <button type="button">b</button>
      </Slot>,
    );
    rerender(
      <Slot ref={fnRef}>
        <button type="button">b</button>
      </Slot>,
    );
    // A new composed ref each render would detach (null) and reattach on every commit.
    expect(fnRef).toHaveBeenCalledTimes(1);
    expect(fnRef).toHaveBeenCalledWith(screen.getByRole("button"));
  });

  it("runs the child handler first, then the slot handler", () => {
    const order: string[] = [];
    render(
      <Slot onClick={() => order.push("slot")}>
        <button type="button" onClick={() => order.push("child")}>
          b
        </button>
      </Slot>,
    );
    fireEvent.click(screen.getByRole("button"));
    expect(order).toEqual(["child", "slot"]);
  });

  it("skips the slot handler when the child prevents default", () => {
    const slot = vi.fn();
    render(
      <Slot onClick={slot}>
        <button type="button" onClick={(e) => e.preventDefault()}>
          b
        </button>
      </Slot>,
    );
    fireEvent(
      screen.getByRole("button"),
      createEvent.click(screen.getByRole("button"), { cancelable: true }),
    );
    expect(slot).not.toHaveBeenCalled();
  });

  it("renders nothing without a valid element child", () => {
    const { container } = render(<Slot>text</Slot>);
    expect(container.innerHTML).toBe("");
  });
});
