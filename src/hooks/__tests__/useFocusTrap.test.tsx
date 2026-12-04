import { fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { useFocusTrap } from "../useFocusTrap";

// jsdom lays nothing out, so every element reports no offsetParent; treat them all as visible
const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetParent");
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "offsetParent", { configurable: true, get: () => document.body });
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((fn) => {
    fn(0);
    return 0;
  });
});
afterAll(() => {
  if (original) Object.defineProperty(HTMLElement.prototype, "offsetParent", original);
  vi.restoreAllMocks();
});

const Dialog = ({ open }: { open: boolean }) => {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, open);
  return open ? (
    <div ref={ref} role="dialog">
      <button>first</button>
      <button disabled>off</button>
      <a href="#x">middle</a>
      <button>last</button>
    </div>
  ) : null;
};

const Page = ({ open }: { open: boolean }) => (
  <>
    <button>opener</button>
    <Dialog open={open} />
  </>
);

describe("useFocusTrap", () => {
  it("moves focus into the dialog when it opens", () => {
    render(<Page open />);
    expect(screen.getByText("first")).toHaveFocus();
  });

  it("wraps Tab from the last control to the first, and Shift+Tab back", () => {
    render(<Page open />);
    screen.getByText("last").focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(screen.getByText("first")).toHaveFocus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(screen.getByText("last")).toHaveFocus();
  });

  it("leaves Tab alone when a control inside already handled it", () => {
    render(<Page open />);
    screen.getByText("last").focus();
    const event = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    event.preventDefault();
    document.dispatchEvent(event);
    expect(screen.getByText("last")).toHaveFocus();
  });

  it("gives focus back to whatever had it before", () => {
    const { rerender } = render(<Page open={false} />);
    screen.getByText("opener").focus();
    rerender(<Page open />);
    expect(screen.getByText("first")).toHaveFocus();
    rerender(<Page open={false} />);
    expect(screen.getByText("opener")).toHaveFocus();
  });
});
