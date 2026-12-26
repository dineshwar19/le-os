import { describe, it, expect } from "vitest";
import { gradeAnswer } from "@/server/modules/revisions/grading";

describe("Quiz answer grading", () => {
  it("MCQ requires an exact case-insensitive match", () => {
    expect(gradeAnswer({ type: "MCQ", correctAnswer: "Redis" }, "redis")).toBe(true);
    expect(gradeAnswer({ type: "MCQ", correctAnswer: "Redis" }, "Memcached")).toBe(false);
  });

  it("an empty answer is never correct", () => {
    expect(gradeAnswer({ type: "SHORT_ANSWER", correctAnswer: "eviction policy" }, "   ")).toBe(false);
  });

  it("a missing correct answer can never be marked correct (regression: matched everything)", () => {
    expect(gradeAnswer({ type: "SHORT_ANSWER", correctAnswer: "" }, "anything at all")).toBe(false);
    expect(gradeAnswer({ type: "MCQ", correctAnswer: "" }, "")).toBe(false);
  });

  it("short answers match when the user's answer contains the expected text", () => {
    expect(gradeAnswer({ type: "SHORT_ANSWER", correctAnswer: "LRU" }, "evict using an LRU policy")).toBe(true);
  });

  it("short answers match when the expected text contains a long-enough user answer", () => {
    expect(gradeAnswer({ type: "SHORT_ANSWER", correctAnswer: "least recently used" }, "least recently")).toBe(true);
    expect(gradeAnswer({ type: "SHORT_ANSWER", correctAnswer: "least recently used" }, "a")).toBe(false);
  });
});
