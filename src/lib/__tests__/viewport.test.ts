import { afterEach, describe, expect, it, vi } from "vitest";
import { FINE_POINTER, hasFinePointer, isTouchFirst } from "../viewport";

const original = window.matchMedia;
const answer = (matching: string) =>
  (window.matchMedia = vi.fn((query: string) => ({
    matches: query === matching,
    media: query,
  })) as unknown as typeof window.matchMedia);

describe("pointer queries", () => {
  afterEach(() => {
    window.matchMedia = original;
  });

  it("reports a mouse or trackpad as a fine pointer", () => {
    answer(FINE_POINTER);
    expect(hasFinePointer()).toBe(true);
    expect(isTouchFirst()).toBe(false);
  });

  it("reports a touchscreen as touch-first", () => {
    answer("(pointer: coarse)");
    expect(hasFinePointer()).toBe(false);
    expect(isTouchFirst()).toBe(true);
  });
});
