import { describe, it, expect } from "vitest";
import { calculateSustainableStreak } from "@/server/modules/analytics/streak";

describe("Sustainable streak (calendar-day keys)", () => {
  const set = (...keys: string[]) => new Set(keys);

  it("counts consecutive active days ending today", () => {
    expect(calculateSustainableStreak(set("2026-12-27", "2026-12-26", "2026-12-25"), set(), "2026-12-27")).toBe(3);
  });

  it("starts from yesterday when today has no activity yet", () => {
    expect(calculateSustainableStreak(set("2026-12-26", "2026-12-25"), set(), "2026-12-27")).toBe(2);
  });

  it("rest days bridge the streak without adding to it", () => {
    expect(
      calculateSustainableStreak(set("2026-12-27", "2026-12-25"), set("2026-12-26"), "2026-12-27")
    ).toBe(2);
  });

  it("crosses month and year boundaries correctly", () => {
    expect(
      calculateSustainableStreak(set("2027-01-01", "2026-12-31", "2026-12-30"), set(), "2027-01-01")
    ).toBe(3);
  });
});
