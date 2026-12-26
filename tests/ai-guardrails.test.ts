import { describe, it, expect } from "vitest";
import { GeneratedRoadmapSchema, GeneratedAssessmentSchema } from "@/server/modules/ai/schemas";

describe("Gemini AI Structured Output Guardrails", () => {
  it("validates well-formed roadmap drafts and rejects invalid structures", () => {
    const valid = GeneratedRoadmapSchema.parse({
      title: "System Design",
      description: "Backend architecture",
      modules: [
        {
          title: "Caching",
          description: "Cache tiers",
          chunks: [
            {
              title: "Redis Architecture",
              description: "In-memory store",
              learningObjectives: "Understand eviction",
              estimatedMinutes: 60,
            },
          ],
        },
      ],
    });
    expect(valid.modules[0].chunks[0].title).toBe("Redis Architecture");
    expect(() => GeneratedRoadmapSchema.parse({ title: "x", modules: [] })).toThrow();
  });

  it("validates generated quiz & flashcard schemas", () => {
    const parsed = GeneratedAssessmentSchema.parse({
      title: "Caching Quiz",
      flashcards: [{ front: "What is LRU?", back: "Least Recently Used eviction" }],
      questions: [
        {
          id: "q1",
          type: "MCQ",
          prompt: "Which policy evicts least recently accessed keys?",
          options: ["LRU", "FIFO"],
          correctAnswer: "LRU",
          explanation: "LRU tracks recency.",
        },
      ],
    });
    expect(parsed.questions).toHaveLength(1);
  });
});
