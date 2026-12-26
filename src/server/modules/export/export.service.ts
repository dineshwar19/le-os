import "server-only";
import { eq, isNull, and } from "drizzle-orm";
import { db } from "@/server/core/db";
import {
  users,
  learningGoals,
  learningPaths,
  learningModules,
  learningChunks,
  learningActivities,
  chunkDependencies,
  studySessions,
  learningNotes,
  noteRevisions,
  learningResources,
  flashcards,
  quizzes,
  quizAttempts,
  revisionSchedules,
  restDays,
  learningProjects,
  projectTasks,
} from "@/server/db/schema";
import type { UserScope } from "@/server/core/scope";
import { escapeIcsText, formatIcsDate } from "./ics";

export type { UserScope } from "@/server/core/scope";

export async function exportFullUserWorkspaceJson(ctx: UserScope) {
  const [
    goals,
    paths,
    modules,
    chunks,
    activities,
    sessions,
    notes,
    resources,
    cards,
    userQuizzes,
    schedules,
    projects,
    tasks,
    dependencies,
    attempts,
    days,
    revisions,
    habitSettings,
  ] = await Promise.all([
    db.select().from(learningGoals).where(eq(learningGoals.userId, ctx.userId)),
    db.select().from(learningPaths).where(and(eq(learningPaths.userId, ctx.userId), isNull(learningPaths.deletedAt))),
    db.select().from(learningModules).where(eq(learningModules.userId, ctx.userId)),
    db.select().from(learningChunks).where(and(eq(learningChunks.userId, ctx.userId), isNull(learningChunks.deletedAt))),
    db.select().from(learningActivities).where(eq(learningActivities.userId, ctx.userId)),
    db.select().from(studySessions).where(eq(studySessions.userId, ctx.userId)),
    db.select().from(learningNotes).where(and(eq(learningNotes.userId, ctx.userId), isNull(learningNotes.deletedAt))),
    db.select().from(learningResources).where(eq(learningResources.userId, ctx.userId)),
    db.select().from(flashcards).where(eq(flashcards.userId, ctx.userId)),
    db.select().from(quizzes).where(eq(quizzes.userId, ctx.userId)),
    db.select().from(revisionSchedules).where(eq(revisionSchedules.userId, ctx.userId)),
    db.select().from(learningProjects).where(and(eq(learningProjects.userId, ctx.userId), isNull(learningProjects.deletedAt))),
    db.select().from(projectTasks).where(eq(projectTasks.userId, ctx.userId)),
    db.select().from(chunkDependencies).where(eq(chunkDependencies.userId, ctx.userId)),
    db.select().from(quizAttempts).where(eq(quizAttempts.userId, ctx.userId)),
    db.select().from(restDays).where(eq(restDays.userId, ctx.userId)),
    db.select().from(noteRevisions).where(eq(noteRevisions.userId, ctx.userId)),
    db
      .select({
        dailyTargetMinutes: users.dailyTargetMinutes,
        weeklyTargetMinutes: users.weeklyTargetMinutes,
        monthlyChunkTarget: users.monthlyChunkTarget,
        themePreference: users.themePreference,
      })
      .from(users)
      .where(eq(users.id, ctx.userId)),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: "1.0.0",
    goals,
    paths,
    modules,
    chunks,
    activities,
    sessions,
    notes,
    resources,
    flashcards: cards,
    quizzes: userQuizzes,
    revisionSchedules: schedules,
    projects,
    projectTasks: tasks,
    chunkDependencies: dependencies,
    quizAttempts: attempts,
    restDays: days,
    noteRevisions: revisions,
    habitSettings: habitSettings[0] ?? null,
  };
}

export async function exportLearningCalendarIcs(ctx: UserScope): Promise<string> {
  const chunks = await db
    .select()
    .from(learningChunks)
    .where(and(eq(learningChunks.userId, ctx.userId), isNull(learningChunks.deletedAt)));

  const schedules = await db
    .select()
    .from(revisionSchedules)
    .where(eq(revisionSchedules.userId, ctx.userId));

  const chunkMap = new Map(chunks.map((c) => [c.id, c.title]));
  const events: string[] = [];

  for (const c of chunks) {
    if (!c.dueDate) continue;
    const start = new Date(c.dueDate);
    const end = new Date(start.getTime() + (c.estimatedMinutes ?? 60) * 60_000);
    events.push(
      [
        "BEGIN:VEVENT",
        `UID:chunk-${c.id}@le-os`,
        `DTSTAMP:${formatIcsDate(new Date())}`,
        `DTSTART:${formatIcsDate(start)}`,
        `DTEND:${formatIcsDate(end)}`,
        `SUMMARY:${escapeIcsText(`Study: ${c.title}`)}`,
        "END:VEVENT",
      ].join("\r\n")
    );
  }

  for (const s of schedules) {
    const start = new Date(s.nextReviewAt);
    const end = new Date(start.getTime() + 30 * 60_000);
    const title = chunkMap.get(s.chunkId) ?? "Topic";
    events.push(
      [
        "BEGIN:VEVENT",
        `UID:rev-${s.id}@le-os`,
        `DTSTAMP:${formatIcsDate(new Date())}`,
        `DTSTART:${formatIcsDate(start)}`,
        `DTEND:${formatIcsDate(end)}`,
        `SUMMARY:${escapeIcsText(`Revision Due: ${title}`)}`,
        "END:VEVENT",
      ].join("\r\n")
    );
  }

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//LE OS//Schedule//EN",
    ...events,
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
