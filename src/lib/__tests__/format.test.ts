import { describe, expect, it } from "vitest";
import { clamp01, monthDay, monthYear, pad2 } from "../format";
import { ease, phase } from "../phase";

describe("format", () => {
  it("clamps progress to 0–1", () => {
    expect([clamp01(-0.5), clamp01(0.4), clamp01(3)]).toEqual([0, 0.4, 1]);
  });

  it("pads to two digits", () => {
    expect([pad2(3), pad2(12), pad2(120)]).toEqual(["03", "12", "120"]);
  });

  it("reads a date-only string in UTC, so it never slips into the previous month", () => {
    expect(monthYear("2026-09-01")).toMatch(/^Sept? 2026$/);
  });

  it("writes a day and short month", () => {
    expect(monthDay("2026-09-24T12:00:00Z")).toMatch(/^24 Sept?$/);
  });
});

describe("phase", () => {
  it("eases 0 → 1 between its two points and holds outside them", () => {
    expect(phase(0.1, 0.2, 0.6)).toBe(0);
    expect(phase(0.4, 0.2, 0.6)).toBeCloseTo(0.5);
    expect(phase(0.9, 0.2, 0.6)).toBe(1);
  });

  it("starts and ends gently", () => {
    expect(ease(0.1)).toBeLessThan(0.1);
    expect(ease(0.9)).toBeGreaterThan(0.9);
  });
});
