import "server-only";
import { reserveAiCall, completeAiCall } from "./usage";
import { resolveAiConfig, type AiTier } from "./config";
import { createProvider, type ChatTurn } from "./providers";
import { parseStrictJson } from "./json";
import {
  GeneratedAssessmentSchema,
  GeneratedBreakdownSchema,
  GeneratedRoadmapSchema,
} from "./schemas";
import type { UserScope } from "@/server/core/scope";

export type { UserScope } from "@/server/core/scope";

interface AiCall {
  feature: string;
  tier: AiTier;
  maxPerMinute: number;
  maxOutputTokens: number;
  messages: ChatTurn[];
  system?: string;
  json?: boolean;
}

/**
 * The single path every AI feature takes: pick provider and model, check the key, reserve quota,
 * call the model, then record usage. The provider is built before the quota is reserved, so a
 * missing API key doesn't spend a call.
 */
async function runAi(ctx: UserScope, call: AiCall): Promise<{ text: string; model: string }> {
  const config = resolveAiConfig();
  const provider = createProvider(config);
  const model = config.models[call.tier];

  const usageId = await reserveAiCall(ctx, call.feature, model, call.maxPerMinute);
  const result = await provider.generate({
    model,
    system: call.system,
    messages: call.messages,
    json: call.json,
    maxOutputTokens: call.maxOutputTokens,
  });
  await completeAiCall(usageId, { inputTokens: result.inputTokens, outputTokens: result.outputTokens });

  return { text: result.text, model };
}

const userMessage = (content: string): ChatTurn[] => [{ role: "user", content }];

/**
 * Generates an editable draft roadmap. NEVER automatically writes to DB or completes chunks.
 */
export async function generateRoadmapDraft(
  ctx: UserScope,
  input: { topic: string; currentLevel: string; goal: string; weeklyHours: number }
) {
  const prompt = `Design a practical, structured learning roadmap for "${input.topic}".
Current level: ${input.currentLevel}.
Goal: ${input.goal}.
Weekly time budget: ${input.weeklyHours} hours.

Return ONLY valid JSON matching this exact structure:
{
  "title": "string",
  "description": "string",
  "modules": [
    {
      "title": "string",
      "description": "string",
      "chunks": [
        {
          "title": "string",
          "description": "string",
          "learningObjectives": "string",
          "estimatedMinutes": 60
        }
      ]
    }
  ]
}
Include 4-5 progressive modules with 3-4 concrete chunks each.`;

  const { text } = await runAi(ctx, {
    feature: "roadmap_generation",
    tier: "quality",
    maxPerMinute: 20,
    maxOutputTokens: 8192,
    json: true,
    messages: userMessage(prompt),
  });
  const draft = parseStrictJson(text, GeneratedRoadmapSchema);
  return { isDraft: true, autoCompleted: false, draft };
}

export async function generateTopicBreakdown(
  ctx: UserScope,
  input: { chunkTitle: string; description?: string | null }
) {
  const prompt = `Break down the study topic "${input.chunkTitle}" (${input.description ?? "no extra context"}) into 5-7 sequential hands-on learning activities.
Return ONLY valid JSON:
{
  "subtopics": [
    { "title": "string", "actionableTask": "string", "estimatedMinutes": 30 }
  ]
}`;

  const { text } = await runAi(ctx, {
    feature: "topic_breakdown",
    tier: "fast",
    maxPerMinute: 25,
    maxOutputTokens: 2048,
    json: true,
    messages: userMessage(prompt),
  });
  const draft = parseStrictJson(text, GeneratedBreakdownSchema);
  return { isDraft: true, autoCompleted: false, draft };
}

export async function explainTopic(
  ctx: UserScope,
  input: { topic: string; level: "BEGINNER" | "INTERMEDIATE" | "ADVANCED"; context?: string }
) {
  const prompt = `Explain "${input.topic}" at a ${input.level} level in clean Markdown.
${input.context ? `Learner context: ${input.context}` : ""}
Structure with:
1. Core Mental Model
2. How It Works Under the Hood (with a concise code or architecture example)
3. Common Pitfalls & Trade-offs
4. 2 Practical Check-Your-Understanding Questions`;

  const { text, model } = await runAi(ctx, {
    feature: "explain_topic",
    tier: input.level === "ADVANCED" ? "quality" : "fast",
    maxPerMinute: 30,
    maxOutputTokens: 4096,
    messages: userMessage(prompt),
  });
  return { markdown: text, model, isDraft: true };
}

export async function generateAssessmentDraft(
  ctx: UserScope,
  input: { topic: string; notesContext?: string; questionCount?: number }
) {
  const count = Math.min(10, Math.max(3, input.questionCount ?? 5));

  const prompt = `Generate ${count} spaced-repetition flashcards and ${count} quiz questions (mix of MCQ and SHORT_ANSWER) for "${input.topic}".
${input.notesContext ? `Reference learner notes: ${input.notesContext.slice(0, 3000)}` : ""}
Return ONLY valid JSON:
{
  "title": "Assessment: ${input.topic}",
  "flashcards": [{ "front": "question", "back": "concise answer" }],
  "questions": [
    {
      "id": "q1",
      "type": "MCQ",
      "prompt": "string",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": "Option A",
      "explanation": "why this is correct"
    }
  ]
}`;

  const { text } = await runAi(ctx, {
    feature: "assessment_generation",
    tier: "fast",
    maxPerMinute: 20,
    maxOutputTokens: 6144,
    json: true,
    messages: userMessage(prompt),
  });
  const draft = parseStrictJson(text, GeneratedAssessmentSchema);
  return { isDraft: true, autoCompleted: false, draft };
}

const MENTOR_INSTRUCTIONS =
  "You are LE OS AI Mentor, a first-principles senior engineering coach. " +
  "Guide with intuition, structured mental models, and concrete examples. " +
  "Never claim you marked a topic complete.";

export async function chatWithAssistant(
  ctx: UserScope,
  input: {
    messages: ChatTurn[];
    contextSummary?: string;
    deepThinking?: boolean;
  }
) {
  const system = input.contextSummary
    ? `${MENTOR_INSTRUCTIONS}\n\nCurrent Learning Context:\n${input.contextSummary}`
    : MENTOR_INSTRUCTIONS;

  const { text, model } = await runAi(ctx, {
    feature: "assistant_chat",
    tier: input.deepThinking ? "quality" : "fast",
    maxPerMinute: 40,
    maxOutputTokens: 2048,
    system,
    messages: input.messages.slice(-12),
  });
  return { reply: text, model };
}

export async function analyzeKnowledgeGaps(
  ctx: UserScope,
  input: {
    completedTopics: string[];
    difficulties: string[];
    missedQuestions: string[];
    weeklyMinutes: number;
  }
) {
  const prompt = `Analyze this learner's recent progress and return concise Markdown with:
1. Detected Knowledge Gaps
2. High-Leverage Revision Note Summary
3. Personalized Next 3 Recommendations

Data:
- Completed topics: ${input.completedTopics.join(", ") || "None yet"}
- Reported difficulties: ${input.difficulties.join("; ") || "None recorded"}
- Missed quiz prompts: ${input.missedQuestions.join("; ") || "None recorded"}
- Weekly study minutes: ${input.weeklyMinutes}`;

  const { text } = await runAi(ctx, {
    feature: "gap_analysis",
    tier: "quality",
    maxPerMinute: 15,
    maxOutputTokens: 2048,
    messages: userMessage(prompt),
  });
  return { analysisMarkdown: text, isDraft: true };
}
