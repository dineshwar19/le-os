import { describe, it, expect } from "vitest";
import {
  compileSyncBundle,
  updateReadmeWithMarkers,
  README_START_MARKER,
  README_END_MARKER,
} from "@/server/modules/github/markdown-compiler";

describe("GitHub Learning Journal Compiler", () => {
  it("excludes private notes and compiles deterministic duplicate-detection hash", () => {
    const input = {
      dateKey: "2026-12-26",
      totalStudySeconds: 5400,
      learningPaths: ["System Design"],
      completedTopics: [{ title: "Redis Architecture", pathSlug: "system-design" }],
      conceptsLearned: ["Single-threaded event loop & I/O multiplexing"],
      practicalWork: ["Benchmarked pipelined commands"],
      challenges: ["Cluster slot resharding"],
      keyTakeaways: ["Understand memory eviction before scaling"],
      nextSteps: ["Study cache stampede mitigation"],
      notes: [
        {
          title: "Private Draft",
          contentMarkdown: "Do not leak this",
          pathSlug: "system-design",
          publishToGithub: false,
        },
        {
          title: "Redis Eviction Policies",
          contentMarkdown: "LRU vs LFU trade-offs",
          pathSlug: "system-design",
          publishToGithub: true,
        },
      ],
    };

    const bundle1 = compileSyncBundle(input);
    const bundle2 = compileSyncBundle(input);

    expect(bundle1.contentHash).toBe(bundle2.contentHash);
    expect(bundle1.files.some((f) => f.path.includes("private-draft"))).toBe(false);
    expect(bundle1.files.some((f) => f.path === "system-design/redis-eviction-policies.md")).toBe(true);
    expect(bundle1.files.some((f) => f.path === "daily-logs/2026-12-26.md")).toBe(true);
  });

  it("preserves custom README content outside LE OS markers", () => {
    const existing = `# Custom Header\n\nMy bio.\n\n${README_START_MARKER}\nOLD\n${README_END_MARKER}\n\nFooter.`;
    const updated = updateReadmeWithMarkers(existing, "NEW_SYNC");
    expect(updated).toContain("# Custom Header");
    expect(updated).toContain("Footer.");
    expect(updated).toContain("NEW_SYNC");
    expect(updated).not.toContain("OLD");
  });
});
