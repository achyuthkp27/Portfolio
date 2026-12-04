import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type Lenis from "lenis";
import { useScrollLock } from "../useScrollLock";

describe("useScrollLock", () => {
  it("holds the page while locked and restores what was there before", () => {
    document.body.style.overflow = "auto";
    const lenis = { stop: vi.fn(), start: vi.fn() } as unknown as Lenis;
    const { rerender } = renderHook(({ locked }) => useScrollLock(locked, lenis), { initialProps: { locked: true } });
    expect(document.body.style.overflow).toBe("hidden");
    expect(lenis.stop).toHaveBeenCalledOnce();
    rerender({ locked: false });
    expect(document.body.style.overflow).toBe("auto");
    expect(lenis.start).toHaveBeenCalledOnce();
  });

  it("does nothing while unlocked", () => {
    document.body.style.overflow = "";
    renderHook(() => useScrollLock(false));
    expect(document.body.style.overflow).toBe("");
  });
});
