import {
  pgTable,
  uuid,
  text,
  integer,
  real,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { v7 as uuidv7 } from "uuid";
import { users } from "./auth";
import { learningChunks } from "./roadmap";

export interface QuizQuestion {
  id: string;
  type: "MCQ" | "SHORT_ANSWER";
  prompt: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
}

export interface QuizAnswerResult {
  questionId: string;
  userAnswer: string;
  isCorrect: boolean;
}

export const flashcards = pgTable(
  "flashcards",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    chunkId: uuid("chunk_id").references(() => learningChunks.id, { onDelete: "set null" }),
    front: text("front").notNull(),
    back: text("back").notNull(),
    stageIndex: integer("stage_index").notNull().default(0),
    easeFactor: real("ease_factor").notNull().default(2.5),
    intervalDays: integer("interval_days").notNull().default(1),
    reviewCount: integer("review_count").notNull().default(0),
    lapses: integer("lapses").notNull().default(0),
    lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
    nextReviewAt: timestamp("next_review_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_flashcards_user_due").on(t.userId, t.nextReviewAt)]
);

export const quizzes = pgTable(
  "quizzes",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    chunkId: uuid("chunk_id").references(() => learningChunks.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    questions: jsonb("questions").$type<QuizQuestion[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_quizzes_user_chunk").on(t.userId, t.chunkId)]
);

export const quizAttempts = pgTable(
  "quiz_attempts",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    quizId: uuid("quiz_id")
      .notNull()
      .references(() => quizzes.id, { onDelete: "cascade" }),
    answers: jsonb("answers").$type<QuizAnswerResult[]>().notNull(),
    scorePercent: integer("score_percent").notNull(),
    totalQuestions: integer("total_questions").notNull(),
    correctCount: integer("correct_count").notNull(),
    missedQuestionIds: jsonb("missed_question_ids").$type<string[]>().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_quiz_attempts_user").on(t.userId, t.completedAt)]
);

export const revisionSchedules = pgTable(
  "revision_schedules",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    chunkId: uuid("chunk_id")
      .notNull()
      .references(() => learningChunks.id, { onDelete: "cascade" }),
    stageIndex: integer("stage_index").notNull().default(0),
    intervalDays: integer("interval_days").notNull().default(1),
    easeFactor: real("ease_factor").notNull().default(2.5),
    lastScorePercent: integer("last_score_percent"),
    lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
    nextReviewAt: timestamp("next_review_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_revision_user_chunk").on(t.userId, t.chunkId),
    index("idx_revision_user_due").on(t.userId, t.nextReviewAt),
  ]
);
