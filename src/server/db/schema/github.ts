import {
  pgTable,
  pgEnum,
  uuid,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { v7 as uuidv7 } from "uuid";
import { users } from "./auth";

export const syncStatusEnum = pgEnum("sync_status", ["PENDING", "SUCCESS", "FAILED"]);

export interface SyncFilePayload {
  path: string;
  content: string;
}

export const githubConnections = pgTable(
  "github_connections",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    githubUserId: text("github_user_id").notNull(),
    githubUsername: text("github_username").notNull(),
    avatarUrl: text("avatar_url"),
    encryptedAccessToken: text("encrypted_access_token").notNull(),
    scopes: text("scopes"),
    connectedAt: timestamp("connected_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uq_github_conn_user").on(t.userId)]
);

export const githubRepositories = pgTable(
  "github_repositories",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => githubConnections.id, { onDelete: "cascade" }),
    owner: text("owner").notNull(),
    name: text("name").notNull(),
    fullName: text("full_name").notNull(),
    branch: text("branch").notNull().default("main"),
    isPrivate: boolean("is_private").notNull().default(false),
    isDefault: boolean("is_default").notNull().default(false),
    baseFolder: text("base_folder").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uq_github_repo_user_full").on(t.userId, t.fullName)]
);

export const githubSyncHistory = pgTable(
  "github_sync_history",
  {
    id: uuid("id").primaryKey().$defaultFn(() => uuidv7()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    repositoryId: uuid("repository_id")
      .notNull()
      .references(() => githubRepositories.id, { onDelete: "cascade" }),
    syncDate: text("sync_date").notNull(), // YYYY-MM-DD
    status: syncStatusEnum("status").notNull().default("PENDING"),
    commitMessage: text("commit_message").notNull(),
    commitSha: text("commit_sha"),
    commitUrl: text("commit_url"),
    contentHash: text("content_hash").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    fileCount: integer("file_count").notNull().default(0),
    filesPayload: jsonb("files_payload").$type<SyncFilePayload[]>().notNull(),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_github_sync_idempotency").on(t.userId, t.idempotencyKey),
    index("idx_github_sync_user_created").on(t.userId, t.createdAt),
  ]
);
