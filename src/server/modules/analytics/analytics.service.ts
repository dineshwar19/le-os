import "server-only";
import { and, avg, count, desc, eq, gte, isNull, lte } from "drizzle-orm";
import { db } from "@/server/core/db";
import {
  users,
  learningGoals,
  learningChunks,
  studySessions,
  flashcards,
  quizAttempts,
  revisionSchedules,
  restDays,
} from "@/server/db/schema";
import { listPathsWithProgress } from "@/server/modules/roadmap/roadmap.service";
import { computeElapsedSeconds } from "@/server/modules/sessions/timer";
import type { UserScope } from "@/server/core/scope";
import { addDaysToKey, resolveTimeZone, toDateKey, weekdayLabel } from "@/lib/time";
import { calculateSustainableStreak } from "./streak";
import { cachedForUser } from "@/server/core/cache";

export type { UserScope } from "@/server/core/scope";

/** How far back activity is read. Covers the 365-day streak window and the 182-day heatmap. */
const HISTORY_DAYS = 370;

const IN_PROGRESS_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "NEEDS_REVISION"] as const;

export async function getDashboardAndAnalytics(ctx: UserScope, timeZone?: string) {
  const tz = resolveTimeZone(timeZone);
  const now = new Date();
  const today = toDateKey(now, tz);
  const historyStart = new Date(now.getTime() - HISTORY_DAYS * 24 * 60 * 60 * 1000);
  const historyKey = addDaysToKey(today, -HISTORY_DAYS);

  const [
    user,
    paths,
    goals,
    statusCounts,
    recentChunks,
    completedRecently,
    sessions,
    dueFlashcardsRow,
    dueTopicsRow,
    quizStats,
    userRestDays,
  ] = await Promise.all([
    db
      .select({
        dailyTargetMinutes: users.dailyTargetMinutes,
        weeklyTargetMinutes: users.weeklyTargetMinutes,
        monthlyChunkTarget: users.monthlyChunkTarget,
        themePreference: users.themePreference,
      })
      .from(users)
      .where(eq(users.id, ctx.userId))
      .then((rows) => rows[0]),
    listPathsWithProgress(ctx),
    db
      .select()
      .from(learningGoals)
      .where(and(eq(learningGoals.userId, ctx.userId), eq(learningGoals.isArchived, false))),
    db
      .select({ status: learningChunks.status, total: count() })
      .from(learningChunks)
      .where(and(eq(learningChunks.userId, ctx.userId), isNull(learningChunks.deletedAt)))
      .groupBy(learningChunks.status),
    db
      .select({
        id: learningChunks.id,
        title: learningChunks.title,
        status: learningChunks.status,
        updatedAt: learningChunks.updatedAt,
      })
      .from(learningChunks)
      .where(and(eq(learningChunks.userId, ctx.userId), isNull(learningChunks.deletedAt)))
      .orderBy(desc(learningChunks.updatedAt))
      .limit(6),
    db
      .select({ completedAt: learningChunks.completedAt })
      .from(learningChunks)
      .where(
        and(
          eq(learningChunks.userId, ctx.userId),
          isNull(learningChunks.deletedAt),
          gte(learningChunks.completedAt, historyStart)
        )
      ),
    db
      .select()
      .from(studySessions)
      .where(and(eq(studySessions.userId, ctx.userId), gte(studySessions.startedAt, historyStart))),
    db
      .select({ value: count() })
      .from(flashcards)
      .where(and(eq(flashcards.userId, ctx.userId), lte(flashcards.nextReviewAt, now))),
    db
      .select({ value: count() })
      .from(revisionSchedules)
      .where(and(eq(revisionSchedules.userId, ctx.userId), lte(revisionSchedules.nextReviewAt, now))),
    db
      .select({ average: avg(quizAttempts.scorePercent), attempts: count() })
      .from(quizAttempts)
      .where(eq(quizAttempts.userId, ctx.userId)),
    db.select().from(restDays).where(and(eq(restDays.userId, ctx.userId), gte(restDays.dateKey, historyKey))),
  ]);

  const activeDateSet = new Set<string>();
  const minutesByDate = new Map<string, number>();

  for (const s of sessions) {
    const key = toDateKey(new Date(s.startedAt), tz);
    const secs = computeElapsedSeconds(s, now);
    if (secs > 0) activeDateSet.add(key);
    minutesByDate.set(key, (minutesByDate.get(key) ?? 0) + Math.round(secs / 60));
  }

  for (const c of completedRecently) {
    if (c.completedAt) activeDateSet.add(toDateKey(new Date(c.completedAt), tz));
  }

  const restDateSet = new Set(userRestDays.map((r) => r.dateKey));
  const currentStreak = calculateSustainableStreak(activeDateSet, restDateSet, today);

  const statusTotal = (statuses: readonly string[]) =>
    statusCounts.filter((s) => statuses.includes(s.status)).reduce((acc, s) => acc + Number(s.total), 0);
  const completedChunks = statusTotal(["COMPLETED"]);
  const pendingChunks = statusTotal(IN_PROGRESS_STATUSES);

  // Weekly chart (last 7 calendar days in the user's zone)
  const weeklyChart: Array<{ date: string; label: string; minutes: number; isRestDay: boolean }> = [];
  let weeklyMinutes = 0;
  let dailyMinutes = 0;
  for (let i = 6; i >= 0; i--) {
    const key = addDaysToKey(today, -i);
    const mins = minutesByDate.get(key) ?? 0;
    weeklyMinutes += mins;
    if (key === today) dailyMinutes = mins;
    weeklyChart.push({
      date: key,
      label: weekdayLabel(key),
      minutes: mins,
      isRestDay: restDateSet.has(key),
    });
  }

  // Monthly (last 30 days)
  let monthlyMinutes = 0;
  let activeDaysLast30 = 0;
  for (let i = 0; i < 30; i++) {
    const key = addDaysToKey(today, -i);
    monthlyMinutes += minutesByDate.get(key) ?? 0;
    if (activeDateSet.has(key) || restDateSet.has(key)) activeDaysLast30++;
  }

  // Heatmap (last 182 days / 26 weeks)
  const heatmap: Array<{ date: string; minutes: number; level: 0 | 1 | 2 | 3 | 4 }> = [];
  for (let i = 181; i >= 0; i--) {
    const key = addDaysToKey(today, -i);
    const mins = minutesByDate.get(key) ?? 0;
    const level: 0 | 1 | 2 | 3 | 4 =
      mins === 0 ? 0 : mins < 30 ? 1 : mins < 60 ? 2 : mins < 120 ? 3 : 4;
    heatmap.push({ date: key, minutes: mins, level });
  }

  const overallProgress =
    paths.length > 0
      ? Math.round(paths.reduce((acc, p) => acc + p.progress.percent, 0) / paths.length)
      : 0;

  const quizAttemptCount = Number(quizStats[0]?.attempts ?? 0);
  const avgQuizAccuracy = quizAttemptCount > 0 ? Math.round(Number(quizStats[0]?.average ?? 0)) : 0;

  const consistencyScore = Math.round((activeDaysLast30 / 30) * 100);
  // Effectiveness combines consistency (40%), chunk completion ratio (30%), and quiz retention (30%)
  const completionRatio =
    completedChunks + pendingChunks > 0
      ? Math.round((completedChunks / (completedChunks + pendingChunks)) * 100)
      : 0;
  const effectivenessScore = Math.round(
    consistencyScore * 0.4 +
      completionRatio * 0.3 +
      (quizAttemptCount > 0 ? avgQuizAccuracy : completionRatio) * 0.3
  );

  // Continue Learning target
  const continuePath = [...paths].sort(
    (a, b) =>
      new Date(b.lastAccessedAt ?? b.updatedAt).getTime() -
      new Date(a.lastAccessedAt ?? a.updatedAt).getTime()
  )[0] ?? null;

  return {
    kpis: {
      activePathsCount: paths.length,
      overallProgressPercent: overallProgress,
      dailyMinutes,
      weeklyMinutes,
      monthlyMinutes,
      completedChunks,
      pendingChunks,
      currentStreak,
      dueFlashcardsCount: Number(dueFlashcardsRow[0]?.value ?? 0),
      dueTopicsCount: Number(dueTopicsRow[0]?.value ?? 0),
      avgQuizAccuracy,
      consistencyScore,
      effectivenessScore,
    },
    targets: {
      dailyTargetMinutes: user?.dailyTargetMinutes ?? 90,
      weeklyTargetMinutes: user?.weeklyTargetMinutes ?? 600,
      monthlyChunkTarget: user?.monthlyChunkTarget ?? 15,
      themePreference: user?.themePreference ?? "dark",
    },
    timeZone: tz,
    continueLearning: continuePath
      ? {
          pathId: continuePath.id,
          pathTitle: continuePath.title,
          progressPercent: continuePath.progress.percent,
          nextChunk: continuePath.nextChunk,
        }
      : null,
    paths,
    goals,
    recentTopics: recentChunks,
    weeklyChart,
    heatmap,
    restDays: userRestDays,
  };
}

/** Dashboard and analytics, cached per user and time zone. Cleared by any write (see withApi). */
export const getDashboardCached = cachedForUser("dashboard", (userId: string, timeZone: string) =>
  getDashboardAndAnalytics({ userId }, timeZone)
);

export async function updateHabitSettings(
  ctx: UserScope,
  input: Partial<{
    dailyTargetMinutes: number;
    weeklyTargetMinutes: number;
    monthlyChunkTarget: number;
    themePreference: "dark" | "light";
  }>
) {
  const [updated] = await db
    .update(users)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(users.id, ctx.userId))
    .returning();
  return updated;
}

export async function toggleRestDay(ctx: UserScope, dateKey: string, reason?: string) {
  const [existing] = await db
    .select()
    .from(restDays)
    .where(and(eq(restDays.userId, ctx.userId), eq(restDays.dateKey, dateKey)));

  if (existing) {
    await db.delete(restDays).where(eq(restDays.id, existing.id));
    return { dateKey, isRestDay: false };
  }

  // Unique (user, date) index: a double-click must not turn into a 500.
  const [created] = await db
    .insert(restDays)
    .values({ userId: ctx.userId, dateKey, reason: reason ?? "Planned recovery day" })
    .onConflictDoNothing()
    .returning();
  return { ...(created ?? {}), dateKey, isRestDay: true };
}
