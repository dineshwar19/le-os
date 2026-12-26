import "server-only";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/server/core/db";
import { learningNotes, noteRevisions, learningChunks } from "@/server/db/schema";
import { NotFoundError } from "@/server/core/errors";
import { assertChunkOwned } from "@/server/core/ownership";
import type { UserScope } from "@/server/core/scope";

export type { UserScope } from "@/server/core/scope";

/** Columns returned for list and search. `contentMarkdown` is omitted; fetch one note for its body. */
const summaryColumns = {
  id: learningNotes.id,
  userId: learningNotes.userId,
  chunkId: learningNotes.chunkId,
  title: learningNotes.title,
  tags: learningNotes.tags,
  category: learningNotes.category,
  isBookmarked: learningNotes.isBookmarked,
  isRevisionNote: learningNotes.isRevisionNote,
  publishToGithub: learningNotes.publishToGithub,
  createdAt: learningNotes.createdAt,
  updatedAt: learningNotes.updatedAt,
  chunkTitle: learningChunks.title,
};

/** Keep at most this many snapshots per note. */
const MAX_REVISIONS_PER_NOTE = 50;

export async function listNotes(
  ctx: UserScope,
  filters?: { chunkId?: string; bookmarked?: boolean; revisionOnly?: boolean; tag?: string }
) {
  const conditions = [eq(learningNotes.userId, ctx.userId), isNull(learningNotes.deletedAt)];
  if (filters?.chunkId) conditions.push(eq(learningNotes.chunkId, filters.chunkId));
  if (filters?.bookmarked) conditions.push(eq(learningNotes.isBookmarked, true));
  if (filters?.revisionOnly) conditions.push(eq(learningNotes.isRevisionNote, true));
  if (filters?.tag) conditions.push(sql`${filters.tag} = ANY(${learningNotes.tags})`);

  return db
    .select(summaryColumns)
    .from(learningNotes)
    .leftJoin(learningChunks, eq(learningChunks.id, learningNotes.chunkId))
    .where(and(...conditions))
    .orderBy(desc(learningNotes.updatedAt));
}

export async function getNote(ctx: UserScope, noteId: string) {
  const [note] = await db
    .select({ ...summaryColumns, contentMarkdown: learningNotes.contentMarkdown })
    .from(learningNotes)
    .leftJoin(learningChunks, eq(learningChunks.id, learningNotes.chunkId))
    .where(
      and(
        eq(learningNotes.id, noteId),
        eq(learningNotes.userId, ctx.userId),
        isNull(learningNotes.deletedAt)
      )
    );
  if (!note) throw new NotFoundError("Note");
  return note;
}

/**
 * Full-text search uses the GIN index on `search_vector`. The substring (ILIKE) fallback only runs
 * when full-text finds nothing, so the common case never does a sequential scan.
 */
export async function searchNotes(ctx: UserScope, query: string) {
  const trimmed = query.trim();
  if (!trimmed) return listNotes(ctx);

  const base = and(eq(learningNotes.userId, ctx.userId), isNull(learningNotes.deletedAt));

  const ftsMatch = sql`${learningNotes.searchVector} @@ websearch_to_tsquery('english', ${trimmed})`;
  const ftsRows = await db
    .select(summaryColumns)
    .from(learningNotes)
    .leftJoin(learningChunks, eq(learningChunks.id, learningNotes.chunkId))
    .where(and(base, ftsMatch))
    .orderBy(
      desc(sql`ts_rank(${learningNotes.searchVector}, websearch_to_tsquery('english', ${trimmed}))`),
      desc(learningNotes.updatedAt)
    );
  if (ftsRows.length > 0) return ftsRows;

  const pattern = `%${trimmed.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return db
    .select(summaryColumns)
    .from(learningNotes)
    .leftJoin(learningChunks, eq(learningChunks.id, learningNotes.chunkId))
    .where(
      and(
        base,
        sql`(${learningNotes.title} ILIKE ${pattern} OR ${learningNotes.contentMarkdown} ILIKE ${pattern})`
      )
    )
    .orderBy(desc(learningNotes.updatedAt));
}

async function pruneRevisions(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], noteId: string) {
  await tx.execute(sql`
    DELETE FROM note_revisions
    WHERE note_id = ${noteId}
      AND id NOT IN (
        SELECT id FROM note_revisions
        WHERE note_id = ${noteId}
        ORDER BY created_at DESC
        LIMIT ${MAX_REVISIONS_PER_NOTE}
      )
  `);
}

export async function createNote(
  ctx: UserScope,
  input: {
    title: string;
    contentMarkdown?: string;
    chunkId?: string | null;
    tags?: string[];
    category?: string | null;
    isBookmarked?: boolean;
    isRevisionNote?: boolean;
    publishToGithub?: boolean;
  }
) {
  if (input.chunkId) await assertChunkOwned(ctx.userId, input.chunkId);

  return db.transaction(async (tx) => {
    const [note] = await tx
      .insert(learningNotes)
      .values({
        userId: ctx.userId,
        chunkId: input.chunkId ?? null,
        title: input.title,
        contentMarkdown: input.contentMarkdown ?? "",
        tags: input.tags ?? [],
        category: input.category ?? null,
        isBookmarked: input.isBookmarked ?? false,
        isRevisionNote: input.isRevisionNote ?? false,
        publishToGithub: input.publishToGithub ?? false,
      })
      .returning();

    await tx.insert(noteRevisions).values({
      userId: ctx.userId,
      noteId: note.id,
      titleSnapshot: note.title,
      contentSnapshot: note.contentMarkdown,
    });

    return note;
  });
}

export async function updateNote(
  ctx: UserScope,
  noteId: string,
  input: Partial<{
    title: string;
    contentMarkdown: string;
    chunkId: string | null;
    tags: string[];
    category: string | null;
    isBookmarked: boolean;
    isRevisionNote: boolean;
    publishToGithub: boolean;
  }>
) {
  if (input.chunkId) await assertChunkOwned(ctx.userId, input.chunkId);

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(learningNotes)
      .where(
        and(
          eq(learningNotes.id, noteId),
          eq(learningNotes.userId, ctx.userId),
          isNull(learningNotes.deletedAt)
        )
      );
    if (!existing) throw new NotFoundError("Note");

    const contentChanged =
      (input.title !== undefined && input.title !== existing.title) ||
      (input.contentMarkdown !== undefined && input.contentMarkdown !== existing.contentMarkdown);

    if (contentChanged) {
      // Snapshot the pre-change content, then prune old snapshots.
      await tx.insert(noteRevisions).values({
        userId: ctx.userId,
        noteId: existing.id,
        titleSnapshot: existing.title,
        contentSnapshot: existing.contentMarkdown,
      });
      await pruneRevisions(tx, existing.id);
    }

    const [updated] = await tx
      .update(learningNotes)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(learningNotes.id, noteId), eq(learningNotes.userId, ctx.userId)))
      .returning();
    if (!updated) throw new NotFoundError("Note");

    return updated;
  });
}

export async function deleteNote(ctx: UserScope, noteId: string) {
  const [deleted] = await db
    .update(learningNotes)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(learningNotes.id, noteId), eq(learningNotes.userId, ctx.userId)))
    .returning();
  if (!deleted) throw new NotFoundError("Note");
  return deleted;
}

export async function listNoteRevisions(ctx: UserScope, noteId: string) {
  return db
    .select()
    .from(noteRevisions)
    .where(and(eq(noteRevisions.noteId, noteId), eq(noteRevisions.userId, ctx.userId)))
    .orderBy(desc(noteRevisions.createdAt))
    .limit(MAX_REVISIONS_PER_NOTE);
}
