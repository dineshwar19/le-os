import { describe, it, expect } from "vitest";
import { resolveAiConfig } from "@/server/modules/ai/config";
import { parseStrictJson } from "@/server/modules/ai/json";
import { z } from "zod";

describe("AI provider configuration", () => {
  it("defaults to Anthropic with Claude fast and quality models", () => {
    const cfg = resolveAiConfig({});
    expect(cfg.provider).toBe("anthropic");
    expect(cfg.models).toEqual({ fast: "claude-haiku-5-5", quality: "claude-sonnet-5-5" });
  });

  it("switches to Gemini and keeps the legacy GEMINI_*_MODEL overrides", () => {
    const cfg = resolveAiConfig({ AI_PROVIDER: "gemini", GEMINI_PRO_MODEL: "gemini-x-pro" });
    expect(cfg.provider).toBe("gemini");
    expect(cfg.models.quality).toBe("gemini-x-pro");
    expect(cfg.models.fast).toBe("gemini-2.5-flash");
  });

  it("lets AI_MODEL_* override any provider's models", () => {
    const cfg = resolveAiConfig({ AI_PROVIDER: "anthropic", AI_MODEL_QUALITY: "claude-opus-5-5" });
    expect(cfg.models.quality).toBe("claude-opus-5-5");
    expect(cfg.models.fast).toBe("claude-haiku-5-5");
  });

  it("rejects an unknown provider", () => {
    expect(() => resolveAiConfig({ AI_PROVIDER: "mistral" })).toThrow(/Unknown AI_PROVIDER/);
  });
});

describe("Model JSON extraction", () => {
  const schema = z.object({ title: z.string() });

  it("extracts an object wrapped in prose or code fences", () => {
    const raw = 'Sure! ```json\n{"title":"Redis"}\n``` Hope that helps.';
    expect(parseStrictJson(raw, schema)).toEqual({ title: "Redis" });
  });

  it("rejects output with no JSON object", () => {
    expect(() => parseStrictJson("no json here", schema)).toThrow(/did not contain a JSON object/);
  });

  it("rejects malformed JSON", () => {
    expect(() => parseStrictJson('{"title": }', schema)).toThrow(/not valid JSON/);
  });
});
