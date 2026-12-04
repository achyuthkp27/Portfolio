import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLocalTime } from "../useLocalTime";

describe("useLocalTime", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T12:05:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("shows the time in the given zone, 12-hour", () => {
    const { result } = renderHook(() => useLocalTime("Asia/Kolkata"));
    expect(result.current).toEqual({ time: "5:35", period: "PM" });
  });

  it("keeps ticking", () => {
    const { result } = renderHook(() => useLocalTime("UTC"));
    expect(result.current.time).toBe("12:05");
    act(() => {
      vi.setSystemTime(new Date("2026-12-04T12:06:00Z"));
      vi.advanceTimersByTime(15_000);
    });
    expect(result.current.time).toBe("12:06");
  });

  it("switches zone at once, not on the next tick", () => {
    const { result, rerender } = renderHook(({ zone }) => useLocalTime(zone), { initialProps: { zone: "UTC" } });
    rerender({ zone: "Asia/Kolkata" });
    expect(result.current.time).toBe("5:35");
  });
});
