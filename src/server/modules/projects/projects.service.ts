import "server-only";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/server/core/db";
import { learningProjects, projectTasks } from "@/server/db/schema";
import { NotFoundError } from "@/server/core/errors";
import { assertChunkOwned, assertPathOwned } from "@/server/core/ownership";
import type { UserScope } from "@/server/core/scope";

export type { UserScope } from "@/server/core/scope";

export async function listProjects(ctx: UserScope) {
  const projects = await db
    .select()
    .from(learningProjects)
    .where(and(eq(learningProjects.userId, ctx.userId), isNull(learningProjects.deletedAt)))
    .orderBy(desc(learningProjects.updatedAt));

  const tasks = await db
    .select()
    .from(projectTasks)
    .where(eq(projectTasks.userId, ctx.userId))
    .orderBy(asc(projectTasks.sortOrder), asc(projectTasks.createdAt));

  const tasksByProject = new Map<string, typeof tasks>();
  for (const t of tasks) {
    const bucket = tasksByProject.get(t.projectId);
    if (bucket) bucket.push(t);
    else tasksByProject.set(t.projectId, [t]);
  }

  return projects.map((p) => {
    const pTasks = tasksByProject.get(p.id) ?? [];
    const completed = pTasks.filter((t) => t.isCompleted).length;
    const progressPercent = pTasks.length > 0 ? Math.round((completed / pTasks.length) * 100) : 0;
    return { ...p, tasks: pTasks, progressPercent };
  });
}

export async function createProject(
  ctx: UserScope,
  input: {
    title: string;
    description?: string;
    pathId?: string | null;
    chunkId?: string | null;
    githubRepoUrl?: string | null;
    technicalChallenges?: string | null;
    architecturalDecisions?: string | null;
  }
) {
  if (input.pathId) await assertPathOwned(ctx.userId, input.pathId);
  if (input.chunkId) await assertChunkOwned(ctx.userId, input.chunkId);

  const [created] = await db
    .insert(learningProjects)
    .values({
      userId: ctx.userId,
      title: input.title,
      description: input.description ?? null,
      pathId: input.pathId ?? null,
      chunkId: input.chunkId ?? null,
      githubRepoUrl: input.githubRepoUrl ?? null,
      technicalChallenges: input.technicalChallenges ?? null,
      architecturalDecisions: input.architecturalDecisions ?? null,
      status: "IN_PROGRESS",
    })
    .returning();
  return created;
}

export async function updateProject(
  ctx: UserScope,
  projectId: string,
  input: Partial<{
    title: string;
    description: string | null;
    status: "PLANNING" | "IN_PROGRESS" | "COMPLETED" | "ON_HOLD";
    githubRepoUrl: string | null;
    technicalChallenges: string | null;
    architecturalDecisions: string | null;
  }>
) {
  const [updated] = await db
    .update(learningProjects)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(learningProjects.id, projectId), eq(learningProjects.userId, ctx.userId)))
    .returning();
  if (!updated) throw new NotFoundError("Project");
  return updated;
}

export async function deleteProject(ctx: UserScope, projectId: string) {
  const [deleted] = await db
    .update(learningProjects)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(learningProjects.id, projectId), eq(learningProjects.userId, ctx.userId)))
    .returning();
  if (!deleted) throw new NotFoundError("Project");
  return deleted;
}

export async function addProjectTask(
  ctx: UserScope,
  projectId: string,
  input: { title: string; milestone?: string | null }
) {
  const [project] = await db
    .select({ id: learningProjects.id })
    .from(learningProjects)
    .where(and(eq(learningProjects.id, projectId), eq(learningProjects.userId, ctx.userId)));
  if (!project) throw new NotFoundError("Project");

  const [task] = await db
    .insert(projectTasks)
    .values({
      userId: ctx.userId,
      projectId,
      title: input.title,
      milestone: input.milestone ?? "Core Milestone",
    })
    .returning();
  return task;
}

export async function toggleProjectTask(ctx: UserScope, taskId: string, isCompleted: boolean) {
  const [updated] = await db
    .update(projectTasks)
    .set({
      isCompleted,
      completedAt: isCompleted ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(and(eq(projectTasks.id, taskId), eq(projectTasks.userId, ctx.userId)))
    .returning();
  if (!updated) throw new NotFoundError("Project task");
  return updated;
}
