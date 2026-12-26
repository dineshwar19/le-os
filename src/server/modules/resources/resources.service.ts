import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/server/core/db";
import { learningResources } from "@/server/db/schema";
import { NotFoundError } from "@/server/core/errors";
import { assertChunkOwned, assertModuleOwned, assertPathOwned } from "@/server/core/ownership";
import type { UserScope } from "@/server/core/scope";

export type { UserScope } from "@/server/core/scope";

export type ResourceType =
  | "YOUTUBE"
  | "DOCS"
  | "GITHUB_REPO"
  | "ARTICLE"
  | "BLOG"
  | "PDF"
  | "COURSE"
  | "OTHER";

export async function listResources(
  ctx: UserScope,
  filters?: { type?: ResourceType; pathId?: string; chunkId?: string }
) {
  const conditions = [eq(learningResources.userId, ctx.userId)];
  if (filters?.type) conditions.push(eq(learningResources.type, filters.type));
  if (filters?.pathId) conditions.push(eq(learningResources.pathId, filters.pathId));
  if (filters?.chunkId) conditions.push(eq(learningResources.chunkId, filters.chunkId));

  return db
    .select()
    .from(learningResources)
    .where(and(...conditions))
    .orderBy(desc(learningResources.createdAt));
}

export async function createResource(
  ctx: UserScope,
  input: {
    title: string;
    url: string;
    type?: ResourceType;
    pathId?: string | null;
    moduleId?: string | null;
    chunkId?: string | null;
    notes?: string | null;
  }
) {
  if (input.pathId) await assertPathOwned(ctx.userId, input.pathId);
  if (input.moduleId) await assertModuleOwned(ctx.userId, input.moduleId);
  if (input.chunkId) await assertChunkOwned(ctx.userId, input.chunkId);

  const [created] = await db
    .insert(learningResources)
    .values({
      userId: ctx.userId,
      title: input.title,
      url: input.url,
      type: input.type ?? "ARTICLE",
      pathId: input.pathId ?? null,
      moduleId: input.moduleId ?? null,
      chunkId: input.chunkId ?? null,
      notes: input.notes ?? null,
    })
    .returning();
  return created;
}

export async function updateResource(
  ctx: UserScope,
  id: string,
  input: Partial<{ title: string; url: string; type: ResourceType; notes: string | null; isCompleted: boolean }>
) {
  const [updated] = await db
    .update(learningResources)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(learningResources.id, id), eq(learningResources.userId, ctx.userId)))
    .returning();
  if (!updated) throw new NotFoundError("Resource");
  return updated;
}

export async function deleteResource(ctx: UserScope, id: string) {
  const [deleted] = await db
    .delete(learningResources)
    .where(and(eq(learningResources.id, id), eq(learningResources.userId, ctx.userId)))
    .returning();
  if (!deleted) throw new NotFoundError("Resource");
  return deleted;
}
