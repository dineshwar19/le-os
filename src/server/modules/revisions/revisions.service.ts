import "server-only";
import { and, asc, count, desc, eq, lte } from "drizzle-orm";
import { db } from "@/server/core/db";
import {
  flashcards,
  quizzes,
  quizAttempts,
  revisionSchedules,
  learningChunks,
  type QuizQuestion,
} from "@/server/db/schema";
import { NotFoundError } from "@/server/core/errors";
import { computeNextRevision, ratingFromQuizScore, type ReviewRating } from "./spaced-repetition";
import { gradeAnswer } from "./grading";
import { assertChunkOwned } from "@/server/core/ownership";
import type { UserScope } from "@/server/core/scope";

export type { UserScope } from "@/server/core/scope";

export async function getDueRevisions(ctx: UserScope) {
  const now = new Date();
  // These queries are independent, so they run together in one round trip.
  const [dueCards, [{ value: allFlashcardsCount }], schedules, chunks, allQuizzes, recentAttempts] =
    await Promise.all([
      db
        .select()
        .from(flashcards)
        .where(and(eq(flashcards.userId, ctx.userId), lte(flashcards.nextReviewAt, now)))
        .orderBy(asc(flashcards.nextReviewAt)),
      db.select({ value: count() }).from(flashcards).where(eq(flashcards.userId, ctx.userId)),
      db
        .select()
        .from(revisionSchedules)
        .where(eq(revisionSchedules.userId, ctx.userId))
        .orderBy(asc(revisionSchedules.nextReviewAt)),
      db
        .select({ id: learningChunks.id, title: learningChunks.title, status: learningChunks.status })
        .from(learningChunks)
        .where(eq(learningChunks.userId, ctx.userId)),
      db
        .select()
        .from(quizzes)
        .where(eq(quizzes.userId, ctx.userId))
        .orderBy(desc(quizzes.createdAt)),
      db
        .select()
        .from(quizAttempts)
        .where(eq(quizAttempts.userId, ctx.userId))
        .orderBy(desc(quizAttempts.completedAt))
        .limit(20),
    ]);
  const chunkMap = new Map(chunks.map((c) => [c.id, c]));

  return {
    dueFlashcards: dueCards.map((c) => ({
      ...c,
      chunkTitle: c.chunkId ? chunkMap.get(c.chunkId)?.title ?? null : null,
    })),
    allFlashcardsCount: Number(allFlashcardsCount),
    topicSchedules: schedules.map((s) => ({
      ...s,
      isDue: new Date(s.nextReviewAt) <= now,
      chunkTitle: chunkMap.get(s.chunkId)?.title ?? "Topic",
    })),
    quizzes: allQuizzes.map((q) => ({
      ...q,
      chunkTitle: q.chunkId ? chunkMap.get(q.chunkId)?.title ?? null : null,
    })),
    recentAttempts,
  };
}

export async function createFlashcards(
  ctx: UserScope,
  items: Array<{ front: string; back: string; chunkId?: string | null }>
) {
  if (items.length === 0) return [];
  const chunkIds = [...new Set(items.map((i) => i.chunkId).filter((v): v is string => Boolean(v)))];
  await Promise.all(chunkIds.map((id) => assertChunkOwned(ctx.userId, id)));
  return db
    .insert(flashcards)
    .values(
      items.map((item) => ({
        userId: ctx.userId,
        chunkId: item.chunkId ?? null,
        front: item.front,
        back: item.back,
      }))
    )
    .returning();
}

export async function reviewFlashcard(ctx: UserScope, cardId: string, rating: ReviewRating) {
  const [card] = await db
    .select()
    .from(flashcards)
    .where(and(eq(flashcards.id, cardId), eq(flashcards.userId, ctx.userId)));
  if (!card) throw new NotFoundError("Flashcard");

  const now = new Date();
  const next = computeNextRevision(
    {
      stageIndex: card.stageIndex,
      easeFactor: card.easeFactor,
      intervalDays: card.intervalDays,
      lapses: card.lapses,
    },
    rating,
    now
  );

  const [updated] = await db
    .update(flashcards)
    .set({
      stageIndex: next.stageIndex,
      easeFactor: next.easeFactor,
      intervalDays: next.intervalDays,
      lapses: next.lapses,
      reviewCount: card.reviewCount + 1,
      lastReviewedAt: now,
      nextReviewAt: next.nextReviewAt,
      updatedAt: now,
    })
    .where(and(eq(flashcards.id, cardId), eq(flashcards.userId, ctx.userId)))
    .returning();

  return updated;
}

export async function createQuiz(
  ctx: UserScope,
  input: { title: string; chunkId?: string | null; questions: QuizQuestion[] }
) {
  if (input.chunkId) await assertChunkOwned(ctx.userId, input.chunkId);
  const [created] = await db
    .insert(quizzes)
    .values({
      userId: ctx.userId,
      chunkId: input.chunkId ?? null,
      title: input.title,
      questions: input.questions,
    })
    .returning();
  return created;
}

export async function submitQuizAttempt(
  ctx: UserScope,
  quizId: string,
  submittedAnswers: Record<string, string>
) {
  const [quiz] = await db
    .select()
    .from(quizzes)
    .where(and(eq(quizzes.id, quizId), eq(quizzes.userId, ctx.userId)));
  if (!quiz) throw new NotFoundError("Quiz");

  const results = quiz.questions.map((q) => {
    const userAnswer = (submittedAnswers[q.id] ?? "").trim();
    return {
      questionId: q.id,
      userAnswer,
      isCorrect: gradeAnswer(q, userAnswer),
    };
  });

  const correctCount = results.filter((r) => r.isCorrect).length;
  const totalQuestions = Math.max(1, quiz.questions.length);
  const scorePercent = Math.round((correctCount / totalQuestions) * 100);
  const missedQuestionIds = results.filter((r) => !r.isCorrect).map((r) => r.questionId);

  // Attempt + schedule update commit together, so a failure can't record an attempt without its schedule.
  return db.transaction(async (tx) => {
    const [attempt] = await tx
      .insert(quizAttempts)
      .values({
        userId: ctx.userId,
        quizId: quiz.id,
        answers: results,
        scorePercent,
        totalQuestions,
        correctCount,
        missedQuestionIds,
      })
      .returning();

    if (quiz.chunkId) {
      const [schedule] = await tx
        .select()
        .from(revisionSchedules)
        .where(and(eq(revisionSchedules.userId, ctx.userId), eq(revisionSchedules.chunkId, quiz.chunkId)));

      const rating = ratingFromQuizScore(scorePercent);
      const now = new Date();
      const next = computeNextRevision(
        {
          stageIndex: schedule?.stageIndex ?? 0,
          easeFactor: schedule?.easeFactor ?? 2.5,
          intervalDays: schedule?.intervalDays ?? 1,
          lapses: 0,
        },
        rating,
        now
      );

      // Upsert on (user, chunk): concurrent submissions update the row instead of violating the unique index.
      await tx
        .insert(revisionSchedules)
        .values({
          userId: ctx.userId,
          chunkId: quiz.chunkId,
          stageIndex: next.stageIndex,
          intervalDays: next.intervalDays,
          easeFactor: next.easeFactor,
          lastScorePercent: scorePercent,
          lastReviewedAt: now,
          nextReviewAt: next.nextReviewAt,
        })
        .onConflictDoUpdate({
          target: [revisionSchedules.userId, revisionSchedules.chunkId],
          set: {
            stageIndex: next.stageIndex,
            intervalDays: next.intervalDays,
            easeFactor: next.easeFactor,
            lastScorePercent: scorePercent,
            lastReviewedAt: now,
            nextReviewAt: next.nextReviewAt,
            updatedAt: now,
          },
        });
    }

    return { attempt, questions: quiz.questions };
  });
}
