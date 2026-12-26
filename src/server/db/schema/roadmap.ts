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
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import { users } from "./auth";

export const chunkStatusEnum = pgEnum("chunk_status", [
  "NOT_STARTED",
  "IN_PROGRESS",
  "COMPLETED",
  "NEEDS_REVISION",
  "ON_HOLD",
]);

export const priorityEnum = pgEnum("priority_level", ["LOW", "MEDIUM", "HIGH", "CRITICAL"]);

export const learningGoals = pgTable(
  "learning_goals",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    targetDate: timestamp("target_date", { withTimezone: true }),
    isArchived: boolean("is_archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_goals_user").on(t.userId)]
);

export const learningPaths = pgTable(
  "learning_paths",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    goalId: uuid("goal_id").references(() => learningGoals.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    priority: priorityEnum("priority").notNull().default("MEDIUM"),
    targetDate: timestamp("target_date", { withTimezone: true }),
    lastAccessedAt: timestamp("last_accessed_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_paths_user_slug").on(t.userId, t.slug),
    index("idx_paths_user_accessed").on(t.userId, t.lastAccessedAt),
  ]
);

export const learningModules = pgTable(
  "learning_modules",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    pathId: uuid("path_id")
      .notNull()
      .references(() => learningPaths.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_modules_path_order").on(t.userId, t.pathId, t.sortOrder)]
);

export const learningChunks = pgTable(
  "learning_chunks",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    moduleId: uuid("module_id")
      .notNull()
      .references(() => learningModules.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    learningObjectives: text("learning_objectives"),
    status: chunkStatusEnum("status").notNull().default("NOT_STARTED"),
    priority: priorityEnum("priority").notNull().default("MEDIUM"),
    sortOrder: integer("sort_order").notNull().default(0),
    estimatedMinutes: integer("estimated_minutes"),
    dueDate: timestamp("due_date", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_chunks_module_order").on(t.userId, t.moduleId, t.sortOrder),
    index("idx_chunks_user_status").on(t.userId, t.status),
  ]
);

export const learningActivities = pgTable(
  "learning_activities",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    chunkId: uuid("chunk_id")
      .notNull()
      .references(() => learningChunks.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    isCompleted: boolean("is_completed").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_activities_chunk").on(t.userId, t.chunkId, t.sortOrder)]
);

export const chunkDependencies = pgTable(
  "chunk_dependencies",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    chunkId: uuid("chunk_id")
      .notNull()
      .references(() => learningChunks.id, { onDelete: "cascade" }),
    prerequisiteChunkId: uuid("prerequisite_chunk_id")
      .notNull()
      .references(() => learningChunks.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_chunk_dep_pair").on(t.userId, t.chunkId, t.prerequisiteChunkId),
    check("chk_no_self_dependency", sql`${t.chunkId} <> ${t.prerequisiteChunkId}`),
  ]
);
