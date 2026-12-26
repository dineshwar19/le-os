import { describe, it, expect } from "vitest";
import { computeElapsedSeconds, MAX_UNBROKEN_SECONDS } from "@/server/modules/sessions/timer";

describe("Resilient Study Session Timer", () => {
  it("accumulates live delta while ACTIVE", () => {
    const lastResumed = new Date("2026-12-26T10:00:00.000Z");
    const now = new Date("2026-12-26T10:15:30.000Z");
    expect(
      computeElapsedSeconds(
        { status: "ACTIVE", accumulatedSeconds: 600, lastResumedAt: lastResumed },
        now
      )
    ).toBe(600 + 930);
  });

  it("returns frozen accumulated seconds when PAUSED or COMPLETED", () => {
    const lastResumed = new Date("2026-12-26T10:00:00.000Z");
    const now = new Date("2026-12-26T12:00:00.000Z");
    expect(
      computeElapsedSeconds(
        { status: "PAUSED", accumulatedSeconds: 1200, lastResumedAt: lastResumed },
        now
      )
    ).toBe(1200);
  });
});

describe("Unbroken running time cap", () => {
  it("stops counting an ACTIVE session after the cap (forgotten session)", () => {
    const lastResumed = new Date("2026-12-20T10:00:00.000Z");
    const now = new Date("2026-12-27T10:00:00.000Z");
    expect(
      computeElapsedSeconds({ status: "ACTIVE", accumulatedSeconds: 0, lastResumedAt: lastResumed }, now)
    ).toBe(MAX_UNBROKEN_SECONDS);
  });
});
