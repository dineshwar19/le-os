import { describe, it, expect } from "vitest";
import { addDaysToKey, dayBoundsInZone, isValidTimeZone, toDateKey } from "@/lib/time";

describe("Time-zone aware day keys", () => {
  it("uses the user's zone, not UTC, to pick the calendar day", () => {
    // 2026-12-27 00:30 in Kolkata (UTC+5:30) is 2026-12-26 19:00 UTC.
    const instant = new Date("2026-12-26T19:00:00.000Z");
    expect(toDateKey(instant, "UTC")).toBe("2026-12-26");
    expect(toDateKey(instant, "Asia/Kolkata")).toBe("2026-12-27");
  });

  it("day bounds for a non-UTC zone are offset from UTC midnight", () => {
    const { start, end } = dayBoundsInZone("2026-12-27", "Asia/Kolkata");
    expect(start.toISOString()).toBe("2026-12-26T18:30:00.000Z");
    expect(end.toISOString()).toBe("2026-12-27T18:30:00.000Z");
  });

  it("day bounds stay 24h wide across a DST transition", () => {
    // US DST begins 2026-03-08: that local day is 23 hours long.
    const { start, end } = dayBoundsInZone("2026-03-08", "America/New_York");
    expect((end.getTime() - start.getTime()) / 3_600_000).toBe(23);
  });

  it("adds calendar days across month and leap-year boundaries", () => {
    expect(addDaysToKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysToKey("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDaysToKey("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("validates IANA zone names", () => {
    expect(isValidTimeZone("Asia/Kolkata")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(isValidTimeZone(null)).toBe(false);
  });
});
