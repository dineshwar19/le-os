import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "./db";
import { learningChunks, learningModules, learningPaths } from "@/server/db/schema";
import { NotFoundError } from "./errors";

/**
 * Verifies that a row referenced by id belongs to the user (and is not soft-deleted).
 * Call this before storing any cross-entity reference (chunkId, moduleId, pathId).
 */
export async function assertChunkOwned(userId: string, chunkId: string): Promise<void> {
  const [row] = await db
    .select({ id: learningChunks.id })
    .from(learningChunks)
    .where(
      and(eq(learningChunks.id, chunkId), eq(learningChunks.userId, userId), isNull(learningChunks.deletedAt))
    );
  if (!row) throw new NotFoundError("Learning chunk");
}

export async function assertModuleOwned(userId: string, moduleId: string): Promise<void> {
  const [row] = await db
    .select({ id: learningModules.id })
    .from(learningModules)
    .where(and(eq(learningModules.id, moduleId), eq(learningModules.userId, userId)));
  if (!row) throw new NotFoundError("Learning module");
}

export async function assertPathOwned(userId: string, pathId: string): Promise<void> {
  const [row] = await db
    .select({ id: learningPaths.id })
    .from(learningPaths)
    .where(and(eq(learningPaths.id, pathId), eq(learningPaths.userId, userId), isNull(learningPaths.deletedAt)));
  if (!row) throw new NotFoundError("Learning path");
}
