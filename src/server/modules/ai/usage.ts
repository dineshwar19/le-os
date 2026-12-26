import "server-only";
import { and, count, eq, gte } from "drizzle-orm";
import { db } from "@/server/core/db";
import { aiUsageLogs } from "@/server/db/schema";
import { RateLimitError } from "@/server/core/errors";
import type { UserScope } from "@/server/core/scope";

const WINDOW_MS = 60_000;

/**
 * Reserves one AI call against the user's per-minute quota and records it. The row is written
 * BEFORE the model is called, so failed or timed-out calls still count toward the limit.
 * The quota lives in Postgres, so it holds across server instances and restarts.
 */
export async function reserveAiCall(
  ctx: UserScope,
  feature: string,
  model: string,
  maxPerMinute: number
): Promise<string> {
  const [{ value }] = await db
    .select({ value: count() })
    .from(aiUsageLogs)
    .where(
      and(eq(aiUsageLogs.userId, ctx.userId), gte(aiUsageLogs.createdAt, new Date(Date.now() - WINDOW_MS)))
    );
  if (Number(value) >= maxPerMinute) throw new RateLimitError();

  const [row] = await db
    .insert(aiUsageLogs)
    .values({ userId: ctx.userId, feature, model })
    .returning({ id: aiUsageLogs.id });
  return row.id;
}

/**
 * Records token usage once the model responds. Best-effort: a logging failure must not discard
 * a successful model response.
 */
export async function completeAiCall(
  usageId: string,
  usage: { inputTokens: number; outputTokens: number }
): Promise<void> {
  try {
    await db
      .update(aiUsageLogs)
      .set({ inputTokens: usage.inputTokens, outputTokens: usage.outputTokens })
      .where(eq(aiUsageLogs.id, usageId));
  } catch (err) {
    console.error("[AI_USAGE_LOG_FAILED]", err);
  }
}
