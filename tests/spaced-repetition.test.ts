import { describe, it, expect } from "vitest";
import { computeNextRevision, ratingFromQuizScore } from "@/server/modules/revisions/spaced-repetition";

describe("Spaced Repetition Engine", () => {
  const fixedNow = new Date("2026-12-26T00:00:00.000Z");

  it("progresses through 1d -> 3d -> 7d -> 14d -> 30d on GOOD ratings", () => {
    let state = { stageIndex: 0, easeFactor: 2.5, intervalDays: 1, lapses: 0 };
    const expected = [3, 7, 14, 30];

    for (const days of expected) {
      const next = computeNextRevision(state, "GOOD", fixedNow);
      expect(next.intervalDays).toBe(days);
      state = next;
    }
  });

  it("resets to 1 day and records lapse on AGAIN", () => {
    const next = computeNextRevision(
      { stageIndex: 3, easeFactor: 2.5, intervalDays: 14, lapses: 0 },
      "AGAIN",
      fixedNow
    );
    expect(next.stageIndex).toBe(0);
    expect(next.intervalDays).toBe(1);
    expect(next.lapses).toBe(1);
  });

  it("maps quiz score percentages to adaptive ratings", () => {
    expect(ratingFromQuizScore(40)).toBe("AGAIN");
    expect(ratingFromQuizScore(65)).toBe("HARD");
    expect(ratingFromQuizScore(85)).toBe("GOOD");
    expect(ratingFromQuizScore(96)).toBe("EASY");
  });
});
