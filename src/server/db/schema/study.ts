import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  index,
  uniqueIndex,
  customType,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import { users } from "./auth";
import { learningPaths, learningModules, learningChunks } from "./roadmap";

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

export const sessionStatusEnum = pgEnum("session_status", ["ACTIVE", "PAUSED", "COMPLETED"]);

export const resourceTypeEnum = pgEnum("resource_type", [
  "YOUTUBE",
  "DOCS",
  "GITHUB_REPO",
  "ARTICLE",
  "BLOG",
  "PDF",
  "COURSE",
  "OTHER",
]);

export const studySessions = pgTable(
  "study_sessions",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    pathId: uuid("path_id").references(() => learningPaths.id, { onDelete: "set null" }),
    chunkId: uuid("chunk_id").references(() => learningChunks.id, { onDelete: "set null" }),
    status: sessionStatusEnum("status").notNull().default("ACTIVE"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    lastResumedAt: timestamp("last_resumed_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    accumulatedSeconds: integer("accumulated_seconds").notNull().default(0),
    sessionNotes: text("session_notes"),
    conceptsLearned: text("concepts_learned"),
    difficulties: text("difficulties"),
    questions: text("questions"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_sessions_user_started").on(t.userId, t.startedAt),
    index("idx_sessions_user_status").on(t.userId, t.status),
    // At most one open (ACTIVE or PAUSED) study session per user, enforced by the database.
    uniqueIndex("uq_sessions_one_open_per_user")
      .on(t.userId)
      .where(sql`${t.status} <> 'COMPLETED'`),
  ]
);

export const learningNotes = pgTable(
  "learning_notes",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    chunkId: uuid("chunk_id").references(() => learningChunks.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    contentMarkdown: text("content_markdown").notNull().default(""),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    category: text("category"),
    isBookmarked: boolean("is_bookmarked").notNull().default(false),
    isRevisionNote: boolean("is_revision_note").notNull().default(false),
    publishToGithub: boolean("publish_to_github").notNull().default(false),
    searchVector: tsvector("search_vector").generatedAlwaysAs(
      sql`setweight(to_tsvector('english', coalesce(title, '')), 'A') || setweight(to_tsvector('english', coalesce(content_markdown, '')), 'B')`
    ),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_notes_user_updated").on(t.userId, t.updatedAt),
    index("idx_notes_fts_gin").using("gin", t.searchVector),
  ]
);

export const noteRevisions = pgTable(
  "note_revisions",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    noteId: uuid("note_id")
      .notNull()
      .references(() => learningNotes.id, { onDelete: "cascade" }),
    titleSnapshot: text("title_snapshot").notNull(),
    contentSnapshot: text("content_snapshot").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_note_revisions_note").on(t.userId, t.noteId, t.createdAt)]
);

export const learningResources = pgTable(
  "learning_resources",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    pathId: uuid("path_id").references(() => learningPaths.id, { onDelete: "set null" }),
    moduleId: uuid("module_id").references(() => learningModules.id, { onDelete: "set null" }),
    chunkId: uuid("chunk_id").references(() => learningChunks.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    url: text("url").notNull(),
    type: resourceTypeEnum("type").notNull().default("ARTICLE"),
    notes: text("notes"),
    isCompleted: boolean("is_completed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_resources_user_chunk").on(t.userId, t.chunkId)]
);
