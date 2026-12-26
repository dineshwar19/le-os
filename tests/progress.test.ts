import { describe, it, expect } from "vitest";
import {
  calculateChunkProgress,
  calculateModuleProgress,
  calculatePathProgress,
  wouldCreateCycle,
} from "@/server/modules/roadmap/progress";

describe("Deterministic Progress Rollups", () => {
  it("computes chunk progress from status and activities", () => {
    expect(calculateChunkProgress({ status: "NOT_STARTED" })).toBe(0);
    expect(calculateChunkProgress({ status: "COMPLETED" })).toBe(100);
    expect(calculateChunkProgress({ status: "IN_PROGRESS" })).toBe(50);
    expect(
      calculateChunkProgress({
        status: "IN_PROGRESS",
        activities: [{ isCompleted: true }, { isCompleted: true }, { isCompleted: false }, { isCompleted: false }],
      })
    ).toBe(50);
  });

  it("excludes ON_HOLD chunks from active module and path progress denominators", () => {
    const modStats = calculateModuleProgress([
      { status: "COMPLETED" },
      { status: "NOT_STARTED" },
      { status: "ON_HOLD" },
    ]);
    expect(modStats).toEqual({ percent: 50, completed: 1, activeTotal: 2, onHold: 1 });

    const pathStats = calculatePathProgress([
      { chunks: [{ status: "COMPLETED" }, { status: "COMPLETED" }] },
      { chunks: [{ status: "NOT_STARTED" }, { status: "NOT_STARTED" }] },
    ]);
    expect(pathStats.percent).toBe(50);
  });

  it("detects direct and transitive dependency cycles in DAG", () => {
    const edges = [
      { chunkId: "B", prerequisiteChunkId: "A" },
      { chunkId: "C", prerequisiteChunkId: "B" },
    ];
    expect(wouldCreateCycle(edges, "A", "A")).toBe(true);
    expect(wouldCreateCycle(edges, "A", "C")).toBe(true);
    expect(wouldCreateCycle(edges, "D", "C")).toBe(false);
  });
});
