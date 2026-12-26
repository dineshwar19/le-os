import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import { AppError } from "@/server/core/errors";
import type { AiConfig } from "./config";

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface GenerateInput {
  model: string;
  system?: string;
  messages: ChatTurn[];
  /** Ask for a JSON object. The caller still validates the result. */
  json?: boolean;
  maxOutputTokens: number;
}

export interface GenerateOutput {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

/** The only surface the rest of the app uses. Each vendor is one adapter below. */
export interface LlmProvider {
  readonly name: AiConfig["provider"];
  generate(input: GenerateInput): Promise<GenerateOutput>;
}

const JSON_INSTRUCTION = "Respond with a single valid JSON object only. No prose and no code fences.";

function anthropicProvider(apiKey: string): LlmProvider {
  const client = new Anthropic({ apiKey });

  return {
    name: "anthropic",
    async generate({ model, system, messages, json, maxOutputTokens }) {
      // The Messages API requires the conversation to start with a user turn.
      const firstUser = messages.findIndex((m) => m.role === "user");
      if (firstUser === -1) {
        throw new AppError("AI_INVALID_INPUT", "The AI request contained no user message.", 400);
      }

      const systemPrompt = [system, json ? JSON_INSTRUCTION : undefined].filter(Boolean).join("\n\n");
      const response = await client.messages.create({
        model,
        max_tokens: maxOutputTokens,
        ...(systemPrompt ? { system: systemPrompt } : {}),
        messages: messages.slice(firstUser).map((m) => ({ role: m.role, content: m.content })),
      });

      const text = response.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
      return {
        text,
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
      };
    },
  };
}

function geminiProvider(apiKey: string): LlmProvider {
  const ai = new GoogleGenAI({ apiKey });

  return {
    name: "gemini",
    async generate({ model, system, messages, json, maxOutputTokens }) {
      const response = await ai.models.generateContent({
        model,
        contents: messages.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        })),
        config: {
          ...(system ? { systemInstruction: system } : {}),
          ...(json ? { responseMimeType: "application/json" } : {}),
          maxOutputTokens,
        },
      });

      return {
        text: response.text ?? "",
        inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
      };
    },
  };
}

/** Builds the adapter for the configured provider. Fails with 503 if its API key is missing. */
export function createProvider(config: AiConfig, env: Record<string, string | undefined> = process.env): LlmProvider {
  if (config.provider === "anthropic") {
    const key = env.ANTHROPIC_API_KEY;
    if (!key) {
      throw new AppError(
        "AI_NOT_CONFIGURED",
        "ANTHROPIC_API_KEY is not configured on the server. Add it to .env.local to enable AI features.",
        503
      );
    }
    return anthropicProvider(key);
  }

  const key = env.GEMINI_API_KEY;
  if (!key) {
    throw new AppError(
      "AI_NOT_CONFIGURED",
      "GEMINI_API_KEY is not configured on the server. Add it to .env.local to enable AI features.",
      503
    );
  }
  return geminiProvider(key);
}
