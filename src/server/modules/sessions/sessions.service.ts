import "server-only";
import { and, desc, eq, gte, inArray, ne } from "drizzle-orm";
import { db } from "@/server/core/db";
import { studySessions, learningPaths, learningChunks } from "@/server/db/schema";
import { ConflictError, NotFoundError } from "@/server/core/errors";
import type { UserScope } from "@/server/core/scope";
import { addDaysToKey, dayStartInZone, resolveTimeZone, toDateKey } from "@/lib/time";
import { computeElapsedSeconds } from "./timer";

export type { UserScope } from "@/server/core/scope";

/** Postgres unique_violation, possibly wrapped by the query layer. */
function isUniqueViolation(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? (err as { cause?: { code?: string } })?.cause?.code;
  return code === "23505";
}

export async function getActiveSession(ctx: UserScope) {
  const [active] = await db
    .select()
    .from(studySessions)
    .where(and(eq(studySessions.userId, ctx.userId), ne(studySessions.status, "COMPLETED")))
    .orderBy(desc(studySessions.startedAt))
    .limit(1);

  if (!active) return null;
  return {
    ...active,
    elapsedSeconds: computeElapsedSeconds(active),
  };
}

export async function startSession(
  ctx: UserScope,
  input: { pathId?: string | null; chunkId?: string | null }
) {
  if (input.chunkId) {
    const [chunk] = await db
      .select({ id: learningChunks.id })
      .from(learningChunks)
      .where(and(eq(learningChunks.id, input.chunkId), eq(learningChunks.userId, ctx.userId)));
    if (!chunk) throw new NotFoundError("Learning chunk");
  }

  if (input.pathId) {
    const [path] = await db
      .select({ id: learningPaths.id })
      .from(learningPaths)
      .where(and(eq(learningPaths.id, input.pathId), eq(learningPaths.userId, ctx.userId)));
    if (!path) throw new NotFoundError("Learning path");
  }

  const now = new Date();
  let created;
  try {
    // The partial unique index uq_sessions_one_open_per_user makes this race-safe.
    [created] = await db
      .insert(studySessions)
      .values({
        userId: ctx.userId,
        pathId: input.pathId ?? null,
        chunkId: input.chunkId ?? null,
        status: "ACTIVE",
        startedAt: now,
        lastResumedAt: now,
        accumulatedSeconds: 0,
      })
      .returning();
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new ConflictError("You already have an active or paused study session. Stop it first.");
    }
    throw err;
  }

  if (input.chunkId) {
    await db
      .update(learningChunks)
      .set({ status: "IN_PROGRESS", updatedAt: now })
      .where(
        and(
          eq(learningChunks.id, input.chunkId),
          eq(learningChunks.userId, ctx.userId),
          eq(learningChunks.status, "NOT_STARTED")
        )
      );
  }

  return { ...created, elapsedSeconds: 0 };
}

export async function pauseSession(ctx: UserScope, sessionId: string) {
  const [session] = await db
    .select()
    .from(studySessions)
    .where(and(eq(studySessions.id, sessionId), eq(studySessions.userId, ctx.userId)));

  if (!session) throw new NotFoundError("Study session");
  if (session.status !== "ACTIVE") {
    throw new ConflictError("Only an active session can be paused.");
  }

  const now = new Date();
  const accumulated = computeElapsedSeconds(session, now);

  const [updated] = await db
    .update(studySessions)
    .set({
      status: "PAUSED",
      accumulatedSeconds: accumulated,
      updatedAt: now,
    })
    .where(
      and(
        eq(studySessions.id, sessionId),
        eq(studySessions.userId, ctx.userId),
        eq(studySessions.status, "ACTIVE")
      )
    )
    .returning();
  if (!updated) throw new ConflictError("Only an active session can be paused.");

  return { ...updated, elapsedSeconds: accumulated };
}

export async function resumeSession(ctx: UserScope, sessionId: string) {
  const [session] = await db
    .select()
    .from(studySessions)
    .where(and(eq(studySessions.id, sessionId), eq(studySessions.userId, ctx.userId)));

  if (!session) throw new NotFoundError("Study session");
  if (session.status !== "PAUSED") {
    throw new ConflictError("Only a paused session can be resumed.");
  }

  const now = new Date();
  const [updated] = await db
    .update(studySessions)
    .set({
      status: "ACTIVE",
      lastResumedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(studySessions.id, sessionId),
        eq(studySessions.userId, ctx.userId),
        eq(studySessions.status, "PAUSED")
      )
    )
    .returning();
  if (!updated) throw new ConflictError("Only a paused session can be resumed.");

  return { ...updated, elapsedSeconds: updated.accumulatedSeconds };
}

export async function stopSession(
  ctx: UserScope,
  sessionId: string,
  reflections?: {
    sessionNotes?: string;
    conceptsLearned?: string;
    difficulties?: string;
    questions?: string;
  }
) {
  const [session] = await db
    .select()
    .from(studySessions)
    .where(and(eq(studySessions.id, sessionId), eq(studySessions.userId, ctx.userId)));

  if (!session) throw new NotFoundError("Study session");
  if (session.status === "COMPLETED") {
    return { ...session, elapsedSeconds: session.accumulatedSeconds };
  }

  const now = new Date();
  const totalSeconds = computeElapsedSeconds(session, now);

  const [updated] = await db
    .update(studySessions)
    .set({
      status: "COMPLETED",
      accumulatedSeconds: totalSeconds,
      endedAt: now,
      ...(reflections?.sessionNotes !== undefined ? { sessionNotes: reflections.sessionNotes } : {}),
      ...(reflections?.conceptsLearned !== undefined
        ? { conceptsLearned: reflections.conceptsLearned }
        : {}),
      ...(reflections?.difficulties !== undefined ? { difficulties: reflections.difficulties } : {}),
      ...(reflections?.questions !== undefined ? { questions: reflections.questions } : {}),
      updatedAt: now,
    })
    .where(and(eq(studySessions.id, sessionId), eq(studySessions.userId, ctx.userId)))
    .returning();

  return { ...updated, elapsedSeconds: totalSeconds };
}

export async function updateSessionNotes(
  ctx: UserScope,
  sessionId: string,
  input: Partial<{
    sessionNotes: string;
    conceptsLearned: string;
    difficulties: string;
    questions: string;
  }>
) {
  const [updated] = await db
    .update(studySessions)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(studySessions.id, sessionId), eq(studySessions.userId, ctx.userId)))
    .returning();
  if (!updated) throw new NotFoundError("Study session");
  return updated;
}

/**
 * Session history plus today/this-week totals. Totals are computed over the full date range,
 * not over the 60-row list, so they stay correct for heavy users.
 */
export async function listSessionsWithSummaries(ctx: UserScope, timeZone?: string) {
  const tz = resolveTimeZone(timeZone);
  const now = new Date();
  const today = toDateKey(now, tz);
  const todayStart = dayStartInZone(today, tz);
  const weekStart = dayStartInZone(addDaysToKey(today, -6), tz);

  const [rows, weekRows, activeRow] = await Promise.all([
    db
      .select()
      .from(studySessions)
      .where(eq(studySessions.userId, ctx.userId))
      .orderBy(desc(studySessions.startedAt))
      .limit(60),
    db
      .select()
      .from(studySessions)
      .where(and(eq(studySessions.userId, ctx.userId), gte(studySessions.startedAt, weekStart))),
    getActiveSession(ctx),
  ]);

  const pathIds = [...new Set(rows.map((r) => r.pathId).filter((v): v is string => Boolean(v)))];
  const chunkIds = [...new Set(rows.map((r) => r.chunkId).filter((v): v is string => Boolean(v)))];

  const [pathRows, chunkRows] = await Promise.all([
    pathIds.length
      ? db
          .select({ id: learningPaths.id, title: learningPaths.title })
          .from(learningPaths)
          .where(and(eq(learningPaths.userId, ctx.userId), inArray(learningPaths.id, pathIds)))
      : Promise.resolve([]),
    chunkIds.length
      ? db
          .select({ id: learningChunks.id, title: learningChunks.title })
          .from(learningChunks)
          .where(and(eq(learningChunks.userId, ctx.userId), inArray(learningChunks.id, chunkIds)))
      : Promise.resolve([]),
  ]);
  const pathMap = new Map(pathRows.map((p) => [p.id, p.title]));
  const chunkMap = new Map(chunkRows.map((c) => [c.id, c.title]));

  const sessions = rows.map((r) => ({
    ...r,
    elapsedSeconds: computeElapsedSeconds(r, now),
    pathTitle: r.pathId ? pathMap.get(r.pathId) ?? null : null,
    chunkTitle: r.chunkId ? chunkMap.get(r.chunkId) ?? null : null,
  }));

  let todaySeconds = 0;
  let weekSeconds = 0;
  for (const s of weekRows) {
    const secs = computeElapsedSeconds(s, now);
    weekSeconds += secs;
    if (s.startedAt >= todayStart) todaySeconds += secs;
  }

  return {
    activeSession: activeRow,
    todaySeconds,
    weekSeconds,
    sessions,
  };
}
