import { AppError } from "@/server/core/errors";

/** `fast` for short, cheap generations; `quality` for roadmaps, deep explanations and analysis. */
export type AiTier = "fast" | "quality";
export type AiProviderName = "anthropic" | "gemini";

export interface AiConfig {
  provider: AiProviderName;
  models: Record<AiTier, string>;
}

const DEFAULT_MODELS: Record<AiProviderName, Record<AiTier, string>> = {
  anthropic: { fast: "claude-haiku-5-5", quality: "claude-sonnet-5-5" },
  gemini: { fast: "gemini-2.5-flash", quality: "gemini-2.5-pro" },
};

/**
 * Chooses the AI provider and models from the environment.
 * AI_PROVIDER: "anthropic" (default) or "gemini". AI_MODEL_FAST / AI_MODEL_QUALITY override the models.
 * GEMINI_FLASH_MODEL / GEMINI_PRO_MODEL are still honoured for the gemini provider.
 */
export function resolveAiConfig(env: Record<string, string | undefined> = process.env): AiConfig {
  const raw = (env.AI_PROVIDER ?? "anthropic").trim().toLowerCase();
  if (raw !== "anthropic" && raw !== "gemini") {
    throw new AppError(
      "AI_PROVIDER_INVALID",
      `Unknown AI_PROVIDER "${raw}". Use "anthropic" or "gemini".`,
      500
    );
  }

  const defaults = DEFAULT_MODELS[raw];
  const legacy = raw === "gemini" ? { fast: env.GEMINI_FLASH_MODEL, quality: env.GEMINI_PRO_MODEL } : {};

  return {
    provider: raw,
    models: {
      fast: env.AI_MODEL_FAST || legacy.fast || defaults.fast,
      quality: env.AI_MODEL_QUALITY || legacy.quality || defaults.quality,
    },
  };
}
