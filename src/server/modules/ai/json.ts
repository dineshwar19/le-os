import { AppError } from "@/server/core/errors";

/**
 * Parses model output that should be a JSON object. Models sometimes wrap JSON in prose or code
 * fences, so the outermost `{ … }` is taken. The result is validated by the Zod schema.
 */
export function parseStrictJson<T>(rawText: string, schema: { parse: (val: unknown) => T }): T {
  const start = rawText.indexOf("{");
  const end = rawText.lastIndexOf("}");
  if (start === -1 || end <= start) {
    throw new AppError("AI_INVALID_OUTPUT", "The AI response did not contain a JSON object. Please try again.", 502);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText.slice(start, end + 1));
  } catch {
    throw new AppError("AI_INVALID_OUTPUT", "The AI response was not valid JSON. Please try again.", 502);
  }
  return schema.parse(parsed);
}
