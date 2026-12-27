import "server-only";
import { and, asc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/server/core/db";
import {
  learningGoals,
  learningPaths,
  learningModules,
  learningChunks,
  learningActivities,
  chunkDependencies,
  revisionSchedules,
} from "@/server/db/schema";
import { ConflictError, NotFoundError } from "@/server/core/errors";
import type { UserScope } from "@/server/core/scope";
import { slugify } from "@/lib/utils";
import { assertChunkOwned, assertModuleOwned, assertPathOwned } from "@/server/core/ownership";
import {
  calculateChunkProgress,
  calculateModuleProgress,
  calculatePathProgress,
  wouldCreateCycle,
  type ChunkStatus,
} from "./progress";

export type { UserScope } from "@/server/core/scope";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** How often a GET of a roadmap is allowed to write `lastAccessedAt`. */
const LAST_ACCESSED_WRITE_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Serializes structure writes (sort order, slugs, dependency cycle checks) per user, so two
 * concurrent requests can't assign the same sortOrder or both pass the cycle check.
 */
async function lockUserTree(tx: Tx, userId: string) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`);
}

async function uniquePathSlug(tx: Tx, userId: string, title: string): Promise<string> {
  const baseSlug = slugify(title);
  const existing = await tx
    .select({ slug: learningPaths.slug })
    .from(learningPaths)
    .where(eq(learningPaths.userId, userId));
  const used = new Set(existing.map((e) => e.slug));
  let slug = baseSlug;
  let suffix = 2;
  while (used.has(slug)) {
    slug = `${baseSlug}-${suffix++}`;
  }
  return slug;
}

async function nextModuleOrder(tx: Tx, userId: string, pathId: string): Promise<number> {
  const [row] = await tx
    .select({ next: sql<number>`coalesce(max(${learningModules.sortOrder}), -1) + 1`.mapWith(Number) })
    .from(learningModules)
    .where(and(eq(learningModules.pathId, pathId), eq(learningModules.userId, userId)));
  return row?.next ?? 0;
}

async function nextChunkOrder(tx: Tx, userId: string, moduleId: string): Promise<number> {
  const [row] = await tx
    .select({ next: sql<number>`coalesce(max(${learningChunks.sortOrder}), -1) + 1`.mapWith(Number) })
    .from(learningChunks)
    .where(and(eq(learningChunks.moduleId, moduleId), eq(learningChunks.userId, userId)));
  return row?.next ?? 0;
}

async function nextActivityOrder(tx: Tx, userId: string, chunkId: string): Promise<number> {
  const [row] = await tx
    .select({ next: sql<number>`coalesce(max(${learningActivities.sortOrder}), -1) + 1`.mapWith(Number) })
    .from(learningActivities)
    .where(and(eq(learningActivities.chunkId, chunkId), eq(learningActivities.userId, userId)));
  return row?.next ?? 0;
}

// --- Goals ---

export async function listGoals(ctx: UserScope) {
  return db
    .select()
    .from(learningGoals)
    .where(and(eq(learningGoals.userId, ctx.userId), eq(learningGoals.isArchived, false)))
    .orderBy(asc(learningGoals.createdAt));
}

export async function createGoal(
  ctx: UserScope,
  input: { title: string; description?: string; targetDate?: string | null }
) {
  const [goal] = await db
    .insert(learningGoals)
    .values({
      userId: ctx.userId,
      title: input.title,
      description: input.description ?? null,
      targetDate: input.targetDate ? new Date(input.targetDate) : null,
    })
    .returning();
  return goal;
}

export async function deleteGoal(ctx: UserScope, goalId: string) {
  const [deleted] = await db
    .delete(learningGoals)
    .where(and(eq(learningGoals.id, goalId), eq(learningGoals.userId, ctx.userId)))
    .returning();
  if (!deleted) throw new NotFoundError("Learning goal");
  return deleted;
}

// --- Learning Paths ---

export async function listPathsWithProgress(ctx: UserScope) {
  // None of these depend on each other, so they run together in one round trip.
  const [paths, modules, chunks, activities] = await Promise.all([
    db
      .select()
      .from(learningPaths)
      .where(and(eq(learningPaths.userId, ctx.userId), isNull(learningPaths.deletedAt)))
      .orderBy(asc(learningPaths.createdAt)),
    db
      .select()
      .from(learningModules)
      .where(eq(learningModules.userId, ctx.userId))
      .orderBy(asc(learningModules.sortOrder)),
    db
      .select()
      .from(learningChunks)
      .where(and(eq(learningChunks.userId, ctx.userId), isNull(learningChunks.deletedAt)))
      .orderBy(asc(learningChunks.sortOrder)),
    db.select().from(learningActivities).where(eq(learningActivities.userId, ctx.userId)),
  ]);
  if (paths.length === 0) return [];

  // Group once, then assemble: O(rows) instead of O(paths × modules × chunks).
  const actsByChunk = groupBy(activities, (a) => a.chunkId);
  const chunksByModule = groupBy(chunks, (c) => c.moduleId);
  const modulesByPath = groupBy(modules, (m) => m.pathId);

  return paths.map((path) => {
    const pathModules = (modulesByPath.get(path.id) ?? []).map((mod) => {
      const modChunks = (chunksByModule.get(mod.id) ?? []).map((c) => ({
        ...c,
        activities: actsByChunk.get(c.id) ?? [],
      }));
      return { ...mod, chunks: modChunks };
    });

    const progress = calculatePathProgress(pathModules);
    const nextChunk = pathModules
      .flatMap((m) => m.chunks)
      .find((c) => c.status === "IN_PROGRESS" || c.status === "NOT_STARTED" || c.status === "NEEDS_REVISION");

    return {
      ...path,
      moduleCount: pathModules.length,
      progress,
      nextChunk: nextChunk ? { id: nextChunk.id, title: nextChunk.title, status: nextChunk.status } : null,
    };
  });
}

function groupBy<T, K>(rows: T[], key: (row: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const row of rows) {
    const k = key(row);
    const bucket = map.get(k);
    if (bucket) bucket.push(row);
    else map.set(k, [row]);
  }
  return map;
}

export async function getPathTree(ctx: UserScope, pathId: string) {
  const [path] = await db
    .select()
    .from(learningPaths)
    .where(
      and(
        eq(learningPaths.id, pathId),
        eq(learningPaths.userId, ctx.userId),
        isNull(learningPaths.deletedAt)
      )
    );

  if (!path) throw new NotFoundError("Learning path");

  // Write at most once per hour per path, not on every GET.
  const staleBefore = new Date(Date.now() - LAST_ACCESSED_WRITE_INTERVAL_MS);

  // One wave: the last-accessed update and every read are independent once the path is owned.
  // Chunks, activities and dependencies join through the path, so they don't wait for the module list.
  const [, modules, chunkRows, activityRows, depRows] = await Promise.all([
    db
      .update(learningPaths)
      .set({ lastAccessedAt: new Date() })
      .where(
        and(
          eq(learningPaths.id, pathId),
          eq(learningPaths.userId, ctx.userId),
          or(isNull(learningPaths.lastAccessedAt), lt(learningPaths.lastAccessedAt, staleBefore))
        )
      ),
    db
      .select()
      .from(learningModules)
      .where(and(eq(learningModules.pathId, pathId), eq(learningModules.userId, ctx.userId)))
      .orderBy(asc(learningModules.sortOrder), asc(learningModules.createdAt)),
    db
      .select({ chunk: learningChunks })
      .from(learningChunks)
      .innerJoin(learningModules, eq(learningModules.id, learningChunks.moduleId))
      .where(
        and(
          eq(learningModules.pathId, pathId),
          eq(learningModules.userId, ctx.userId),
          eq(learningChunks.userId, ctx.userId),
          isNull(learningChunks.deletedAt)
        )
      )
      .orderBy(asc(learningChunks.sortOrder), asc(learningChunks.createdAt)),
    db
      .select({ activity: learningActivities })
      .from(learningActivities)
      .innerJoin(learningChunks, eq(learningChunks.id, learningActivities.chunkId))
      .innerJoin(learningModules, eq(learningModules.id, learningChunks.moduleId))
      .where(
        and(
          eq(learningModules.pathId, pathId),
          eq(learningModules.userId, ctx.userId),
          eq(learningActivities.userId, ctx.userId),
          isNull(learningChunks.deletedAt)
        )
      )
      .orderBy(asc(learningActivities.sortOrder)),
    db
      .select({ dep: chunkDependencies })
      .from(chunkDependencies)
      .innerJoin(learningChunks, eq(learningChunks.id, chunkDependencies.chunkId))
      .innerJoin(learningModules, eq(learningModules.id, learningChunks.moduleId))
      .where(
        and(
          eq(learningModules.pathId, pathId),
          eq(learningModules.userId, ctx.userId),
          eq(chunkDependencies.userId, ctx.userId)
        )
      ),
  ]);

  const chunks = chunkRows.map((r) => r.chunk);
  const activities = activityRows.map((r) => r.activity);
  const dependencies = depRows.map((r) => r.dep);

  // Prerequisites may live in another path, so resolve their titles by id (only when there are any).
  const prereqIds = [...new Set(dependencies.map((d) => d.prerequisiteChunkId))];
  const prereqChunks = prereqIds.length
    ? await db
        .select({ id: learningChunks.id, title: learningChunks.title, status: learningChunks.status })
        .from(learningChunks)
        .where(and(eq(learningChunks.userId, ctx.userId), inArray(learningChunks.id, prereqIds)))
    : [];
  const prereqMap = new Map(prereqChunks.map((c) => [c.id, c]));

  const actsByChunk = groupBy(activities, (a) => a.chunkId);
  const depsByChunk = groupBy(dependencies, (d) => d.chunkId);
  const chunksByModule = groupBy(chunks, (c) => c.moduleId);

  const moduleTrees = modules.map((mod) => {
    const modChunks = (chunksByModule.get(mod.id) ?? []).map((c) => {
      const chunkActs = actsByChunk.get(c.id) ?? [];
      const prereqs = (depsByChunk.get(c.id) ?? [])
        .map((d) => prereqMap.get(d.prerequisiteChunkId))
        .filter((p): p is { id: string; title: string; status: ChunkStatus } => Boolean(p))
        .map((p) => ({ id: p.id, title: p.title, status: p.status }));

      return {
        ...c,
        activities: chunkActs,
        prerequisites: prereqs,
        progressPercent: calculateChunkProgress({ status: c.status, activities: chunkActs }),
      };
    });

    return {
      ...mod,
      chunks: modChunks,
      progress: calculateModuleProgress(modChunks),
    };
  });

  return {
    ...path,
    modules: moduleTrees,
    progress: calculatePathProgress(moduleTrees),
  };
}

export async function createPath(
  ctx: UserScope,
  input: {
    title: string;
    description?: string;
    goalId?: string | null;
    priority?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
    targetDate?: string | null;
  }
) {
  return db.transaction(async (tx) => {
    await lockUserTree(tx, ctx.userId);
    const slug = await uniquePathSlug(tx, ctx.userId, input.title);
    const [created] = await tx
      .insert(learningPaths)
      .values({
        userId: ctx.userId,
        goalId: input.goalId ?? null,
        title: input.title,
        slug,
        description: input.description ?? null,
        priority: input.priority ?? "MEDIUM",
        targetDate: input.targetDate ? new Date(input.targetDate) : null,
        lastAccessedAt: new Date(),
      })
      .returning();
    return created;
  });
}

/**
 * Creates a full path (modules and chunks) from an AI draft in one transaction, so a failure
 * part-way can't leave an orphaned partial roadmap. Rows are batch-inserted.
 */
export async function importRoadmapDraft(
  ctx: UserScope,
  draft: {
    title: string;
    description?: string | null;
    modules: Array<{
      title: string;
      description?: string | null;
      chunks: Array<{
        title: string;
        description?: string | null;
        learningObjectives?: string | null;
        estimatedMinutes?: number | null;
      }>;
    }>;
  }
) {
  return db.transaction(async (tx) => {
    await lockUserTree(tx, ctx.userId);
    const slug = await uniquePathSlug(tx, ctx.userId, draft.title);
    const [path] = await tx
      .insert(learningPaths)
      .values({
        userId: ctx.userId,
        title: draft.title,
        slug,
        description: draft.description ?? null,
        priority: "HIGH",
        lastAccessedAt: new Date(),
      })
      .returning();

    if (draft.modules.length === 0) return path;

    const modules = await tx
      .insert(learningModules)
      .values(
        draft.modules.map((m, index) => ({
          userId: ctx.userId,
          pathId: path.id,
          title: m.title,
          description: m.description ?? null,
          sortOrder: index,
        }))
      )
      .returning({ id: learningModules.id });

    const chunkRows = draft.modules.flatMap((m, mi) =>
      m.chunks.map((c, ci) => ({
        userId: ctx.userId,
        moduleId: modules[mi].id,
        title: c.title,
        slug: slugify(c.title),
        description: c.description ?? null,
        learningObjectives: c.learningObjectives ?? null,
        estimatedMinutes: c.estimatedMinutes ?? null,
        sortOrder: ci,
      }))
    );
    if (chunkRows.length > 0) {
      await tx.insert(learningChunks).values(chunkRows);
    }

    return path;
  });
}

export async function deletePath(ctx: UserScope, pathId: string) {
  const [deleted] = await db
    .update(learningPaths)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(learningPaths.id, pathId), eq(learningPaths.userId, ctx.userId)))
    .returning();
  if (!deleted) throw new NotFoundError("Learning path");
  return deleted;
}

// --- Modules ---

export async function createModule(
  ctx: UserScope,
  pathId: string,
  input: { title: string; description?: string }
) {
  await assertPathOwned(ctx.userId, pathId);

  return db.transaction(async (tx) => {
    await lockUserTree(tx, ctx.userId);
    const [mod] = await tx
      .insert(learningModules)
      .values({
        userId: ctx.userId,
        pathId,
        title: input.title,
        description: input.description ?? null,
        sortOrder: await nextModuleOrder(tx, ctx.userId, pathId),
      })
      .returning();
    return mod;
  });
}

export async function reorderModules(ctx: UserScope, orderedIds: string[]) {
  if (orderedIds.length === 0) return { reordered: 0 };
  const unique = [...new Set(orderedIds)];
  if (unique.length !== orderedIds.length) {
    throw new ConflictError("Module ids must be unique.");
  }
  const owned = await db
    .select({ id: learningModules.id })
    .from(learningModules)
    .where(and(eq(learningModules.userId, ctx.userId), inArray(learningModules.id, orderedIds)));
  if (owned.length !== orderedIds.length) throw new NotFoundError("Learning module");

  await db.transaction(async (tx) => {
    for (let i = 0; i < orderedIds.length; i++) {
      await tx
        .update(learningModules)
        .set({ sortOrder: i, updatedAt: new Date() })
        .where(and(eq(learningModules.id, orderedIds[i]), eq(learningModules.userId, ctx.userId)));
    }
  });
  return { reordered: orderedIds.length };
}

// --- Chunks ---

export async function createChunk(
  ctx: UserScope,
  moduleId: string,
  input: {
    title: string;
    description?: string;
    learningObjectives?: string;
    priority?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
    estimatedMinutes?: number | null;
    dueDate?: string | null;
  }
) {
  await assertModuleOwned(ctx.userId, moduleId);

  return db.transaction(async (tx) => {
    await lockUserTree(tx, ctx.userId);
    const [chunk] = await tx
      .insert(learningChunks)
      .values({
        userId: ctx.userId,
        moduleId,
        title: input.title,
        slug: slugify(input.title),
        description: input.description ?? null,
        learningObjectives: input.learningObjectives ?? null,
        priority: input.priority ?? "MEDIUM",
        estimatedMinutes: input.estimatedMinutes ?? null,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        sortOrder: await nextChunkOrder(tx, ctx.userId, moduleId),
      })
      .returning();
    return chunk;
  });
}

export async function updateChunk(
  ctx: UserScope,
  chunkId: string,
  input: Partial<{
    title: string;
    description: string | null;
    learningObjectives: string | null;
    status: ChunkStatus;
    priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
    estimatedMinutes: number | null;
    dueDate: string | null;
  }>
) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(learningChunks)
      .where(and(eq(learningChunks.id, chunkId), eq(learningChunks.userId, ctx.userId)));
    if (!existing) throw new NotFoundError("Learning chunk");

    const completedAt =
      input.status === "COMPLETED"
        ? existing.completedAt ?? new Date()
        : input.status
          ? null
          : existing.completedAt;

    const [updated] = await tx
      .update(learningChunks)
      .set({
        ...(input.title !== undefined ? { title: input.title, slug: slugify(input.title) } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.learningObjectives !== undefined
          ? { learningObjectives: input.learningObjectives }
          : {}),
        ...(input.status !== undefined ? { status: input.status, completedAt } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.estimatedMinutes !== undefined ? { estimatedMinutes: input.estimatedMinutes } : {}),
        ...(input.dueDate !== undefined
          ? { dueDate: input.dueDate ? new Date(input.dueDate) : null }
          : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(learningChunks.id, chunkId), eq(learningChunks.userId, ctx.userId)))
      .returning();

    // Schedule the first spaced-repetition review (1 day out) when a chunk is completed.
    if (input.status === "COMPLETED") {
      await tx
        .insert(revisionSchedules)
        .values({
          userId: ctx.userId,
          chunkId: updated.id,
          stageIndex: 0,
          intervalDays: 1,
          nextReviewAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        })
        .onConflictDoNothing();
    }

    return updated;
  });
}

export async function reorderChunks(
  ctx: UserScope,
  items: Array<{ id: string; moduleId: string; sortOrder: number }>
) {
  if (items.length === 0) return { reordered: 0 };
  const chunkIds = [...new Set(items.map((i) => i.id))];
  const moduleIds = [...new Set(items.map((i) => i.moduleId))];

  // Every chunk and every target module must belong to this user, or a chunk could be moved
  // into someone else's module and disappear from the owner's view.
  const [ownedChunks, ownedModules] = await Promise.all([
    db
      .select({ id: learningChunks.id })
      .from(learningChunks)
      .where(and(eq(learningChunks.userId, ctx.userId), inArray(learningChunks.id, chunkIds))),
    db
      .select({ id: learningModules.id })
      .from(learningModules)
      .where(and(eq(learningModules.userId, ctx.userId), inArray(learningModules.id, moduleIds))),
  ]);
  if (ownedChunks.length !== chunkIds.length) throw new NotFoundError("Learning chunk");
  if (ownedModules.length !== moduleIds.length) throw new NotFoundError("Learning module");

  await db.transaction(async (tx) => {
    for (const item of items) {
      await tx
        .update(learningChunks)
        .set({ moduleId: item.moduleId, sortOrder: item.sortOrder, updatedAt: new Date() })
        .where(and(eq(learningChunks.id, item.id), eq(learningChunks.userId, ctx.userId)));
    }
  });
  return { reordered: items.length };
}

export async function addActivity(ctx: UserScope, chunkId: string, title: string) {
  await assertChunkOwned(ctx.userId, chunkId);

  return db.transaction(async (tx) => {
    await lockUserTree(tx, ctx.userId);
    const [activity] = await tx
      .insert(learningActivities)
      .values({
        userId: ctx.userId,
        chunkId,
        title,
        sortOrder: await nextActivityOrder(tx, ctx.userId, chunkId),
      })
      .returning();
    return activity;
  });
}

export async function toggleActivity(ctx: UserScope, activityId: string, isCompleted: boolean) {
  const [updated] = await db
    .update(learningActivities)
    .set({
      isCompleted,
      completedAt: isCompleted ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(and(eq(learningActivities.id, activityId), eq(learningActivities.userId, ctx.userId)))
    .returning();
  if (!updated) throw new NotFoundError("Learning activity");
  return updated;
}

export async function addChunkDependency(
  ctx: UserScope,
  chunkId: string,
  prerequisiteChunkId: string
) {
  await Promise.all([
    assertChunkOwned(ctx.userId, chunkId),
    assertChunkOwned(ctx.userId, prerequisiteChunkId),
  ]);

  return db.transaction(async (tx) => {
    // Lock so two concurrent additions can't each pass the cycle check and then form a cycle together.
    await lockUserTree(tx, ctx.userId);

    const edges = await tx
      .select({
        chunkId: chunkDependencies.chunkId,
        prerequisiteChunkId: chunkDependencies.prerequisiteChunkId,
      })
      .from(chunkDependencies)
      .where(eq(chunkDependencies.userId, ctx.userId));

    if (wouldCreateCycle(edges, chunkId, prerequisiteChunkId)) {
      throw new ConflictError("Adding this prerequisite would create a circular dependency.");
    }

    const [dep] = await tx
      .insert(chunkDependencies)
      .values({ userId: ctx.userId, chunkId, prerequisiteChunkId })
      .onConflictDoNothing()
      .returning();

    return dep ?? { chunkId, prerequisiteChunkId };
  });
}

export async function removeChunkDependency(
  ctx: UserScope,
  chunkId: string,
  prerequisiteChunkId: string
) {
  await db
    .delete(chunkDependencies)
    .where(
      and(
        eq(chunkDependencies.userId, ctx.userId),
        eq(chunkDependencies.chunkId, chunkId),
        eq(chunkDependencies.prerequisiteChunkId, prerequisiteChunkId)
      )
    );
  return { removed: true };
}

export async function listAllUserChunks(ctx: UserScope) {
  const rows = await db
    .select({
      chunk: learningChunks,
      moduleTitle: learningModules.title,
      pathId: learningPaths.id,
      pathTitle: learningPaths.title,
    })
    .from(learningChunks)
    .leftJoin(learningModules, eq(learningModules.id, learningChunks.moduleId))
    .leftJoin(learningPaths, eq(learningPaths.id, learningModules.pathId))
    .where(and(eq(learningChunks.userId, ctx.userId), isNull(learningChunks.deletedAt)));

  return rows.map((r) => ({
    ...r.chunk,
    moduleTitle: r.moduleTitle ?? "Module",
    pathId: r.pathId ?? null,
    pathTitle: r.pathTitle ?? "Path",
  }));
}
