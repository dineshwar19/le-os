import { z } from "zod";

export const GeneratedRoadmapSchema = z.object({
  title: z.string().min(2),
  description: z.string(),
  modules: z
    .array(
      z.object({
        title: z.string().min(2),
        description: z.string(),
        chunks: z
          .array(
            z.object({
              title: z.string().min(2),
              description: z.string(),
              learningObjectives: z.string(),
              estimatedMinutes: z.number().int().min(10).max(600),
            })
          )
          .min(1),
      })
    )
    .min(1),
});

export const GeneratedAssessmentSchema = z.object({
  title: z.string().min(2),
  flashcards: z.array(
    z.object({
      front: z.string().min(2),
      back: z.string().min(2),
    })
  ),
  questions: z.array(
    z.object({
      id: z.string(),
      type: z.enum(["MCQ", "SHORT_ANSWER"]),
      prompt: z.string().min(5),
      options: z.array(z.string()).optional(),
      correctAnswer: z.string().min(1),
      explanation: z.string().min(2),
    })
  ),
});

export const GeneratedBreakdownSchema = z.object({
  subtopics: z.array(
    z.object({
      title: z.string(),
      actionableTask: z.string(),
      estimatedMinutes: z.number().int().min(5).max(180),
    })
  ),
});

export type GeneratedRoadmap = z.infer<typeof GeneratedRoadmapSchema>;
export type GeneratedAssessment = z.infer<typeof GeneratedAssessmentSchema>;
export type GeneratedBreakdown = z.infer<typeof GeneratedBreakdownSchema>;
