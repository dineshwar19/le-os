import "server-only";
import { Octokit } from "@octokit/rest";
import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, isNull, lt } from "drizzle-orm";
import { db } from "@/server/core/db";
import {
  githubConnections,
  githubRepositories,
  githubSyncHistory,
  studySessions,
  learningChunks,
  learningModules,
  learningPaths,
  learningNotes,
  projectTasks,
  type SyncFilePayload,
} from "@/server/db/schema";
import { decryptSecret, encryptSecret, sha256Hex } from "@/server/core/crypto";
import { AppError, ConflictError, NotFoundError } from "@/server/core/errors";
import { compileSyncBundle } from "./markdown-compiler";
import { computeElapsedSeconds } from "@/server/modules/sessions/timer";
import { dayBoundsInZone, resolveTimeZone } from "@/lib/time";
import type { UserScope } from "@/server/core/scope";

export type { UserScope } from "@/server/core/scope";

/** Upload at most this many blobs at once, to stay well inside GitHub's secondary rate limits. */
const BLOB_UPLOAD_CONCURRENCY = 4;

async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function getGitHubConnectionStatus(ctx: UserScope) {
  const [conn] = await db
    .select({
      id: githubConnections.id,
      githubUsername: githubConnections.githubUsername,
      avatarUrl: githubConnections.avatarUrl,
      scopes: githubConnections.scopes,
      connectedAt: githubConnections.connectedAt,
    })
    .from(githubConnections)
    .where(eq(githubConnections.userId, ctx.userId));

  const repos = await db
    .select()
    .from(githubRepositories)
    .where(eq(githubRepositories.userId, ctx.userId))
    .orderBy(desc(githubRepositories.isDefault), desc(githubRepositories.updatedAt));

  return { connection: conn ?? null, repositories: repos };
}

export async function saveGitHubTokenConnection(ctx: UserScope, accessToken: string, scopes?: string) {
  const octokit = new Octokit({ auth: accessToken });
  const { data: ghUser } = await octokit.users.getAuthenticated();
  const encrypted = encryptSecret(accessToken);

  const [existing] = await db
    .select()
    .from(githubConnections)
    .where(eq(githubConnections.userId, ctx.userId));

  if (existing) {
    const [updated] = await db
      .update(githubConnections)
      .set({
        githubUserId: String(ghUser.id),
        githubUsername: ghUser.login,
        avatarUrl: ghUser.avatar_url,
        encryptedAccessToken: encrypted,
        scopes: scopes ?? "repo",
        updatedAt: new Date(),
      })
      .where(eq(githubConnections.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(githubConnections)
    .values({
      userId: ctx.userId,
      githubUserId: String(ghUser.id),
      githubUsername: ghUser.login,
      avatarUrl: ghUser.avatar_url,
      encryptedAccessToken: encrypted,
      scopes: scopes ?? "repo",
    })
    .returning();
  return created;
}

export async function disconnectGitHub(ctx: UserScope) {
  await db.delete(githubConnections).where(eq(githubConnections.userId, ctx.userId));
  return { disconnected: true };
}

async function getAuthenticatedOctokit(ctx: UserScope) {
  const [conn] = await db
    .select()
    .from(githubConnections)
    .where(eq(githubConnections.userId, ctx.userId));
  if (!conn) {
    throw new AppError("GITHUB_NOT_CONNECTED", "Connect your GitHub account first.", 400);
  }
  const token = decryptSecret(conn.encryptedAccessToken);
  return { octokit: new Octokit({ auth: token }), connection: conn };
}

export async function listRemoteRepositories(ctx: UserScope) {
  const { octokit } = await getAuthenticatedOctokit(ctx);
  const { data } = await octokit.repos.listForAuthenticatedUser({
    sort: "updated",
    per_page: 50,
    affiliation: "owner",
  });

  return data.map((r) => ({
    owner: r.owner.login,
    name: r.name,
    fullName: r.full_name,
    defaultBranch: r.default_branch,
    isPrivate: r.private,
  }));
}

export async function selectRepository(
  ctx: UserScope,
  input: {
    owner: string;
    name: string;
    branch: string;
    isPrivate: boolean;
    baseFolder?: string;
    isDefault?: boolean;
  }
) {
  const { connection } = await getAuthenticatedOctokit(ctx);
  const fullName = `${input.owner}/${input.name}`;

  if (input.isDefault !== false) {
    await db
      .update(githubRepositories)
      .set({ isDefault: false })
      .where(eq(githubRepositories.userId, ctx.userId));
  }

  const [existing] = await db
    .select()
    .from(githubRepositories)
    .where(and(eq(githubRepositories.userId, ctx.userId), eq(githubRepositories.fullName, fullName)));

  if (existing) {
    const [updated] = await db
      .update(githubRepositories)
      .set({
        branch: input.branch,
        isPrivate: input.isPrivate,
        baseFolder: input.baseFolder ?? existing.baseFolder,
        isDefault: input.isDefault ?? true,
        updatedAt: new Date(),
      })
      .where(eq(githubRepositories.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(githubRepositories)
    .values({
      userId: ctx.userId,
      connectionId: connection.id,
      owner: input.owner,
      name: input.name,
      fullName,
      branch: input.branch,
      isPrivate: input.isPrivate,
      baseFolder: input.baseFolder ?? "",
      isDefault: input.isDefault ?? true,
    })
    .returning();
  return created;
}

export async function buildSyncPreview(
  ctx: UserScope,
  input: { dateKey: string; repositoryId: string; timeZone?: string }
) {
  const [repo] = await db
    .select()
    .from(githubRepositories)
    .where(and(eq(githubRepositories.id, input.repositoryId), eq(githubRepositories.userId, ctx.userId)));
  if (!repo) throw new NotFoundError("Configured GitHub repository");

  // The journal day is the user's local calendar day, not a UTC day.
  const { start: dayStart, end: dayEnd } = dayBoundsInZone(
    input.dateKey,
    resolveTimeZone(input.timeZone)
  );

  const sessions = await db
    .select()
    .from(studySessions)
    .where(
      and(
        eq(studySessions.userId, ctx.userId),
        gte(studySessions.startedAt, dayStart),
        lt(studySessions.startedAt, dayEnd)
      )
    );

  const paths = await db
    .select()
    .from(learningPaths)
    .where(and(eq(learningPaths.userId, ctx.userId), isNull(learningPaths.deletedAt)));
  const modules = await db
    .select()
    .from(learningModules)
    .where(eq(learningModules.userId, ctx.userId));
  const chunks = await db
    .select()
    .from(learningChunks)
    .where(and(eq(learningChunks.userId, ctx.userId), isNull(learningChunks.deletedAt)));

  const pathMap = new Map(paths.map((p) => [p.id, p]));
  const modMap = new Map(modules.map((m) => [m.id, m]));
  const chunkMap = new Map(chunks.map((c) => [c.id, c]));

  const completedToday = chunks.filter(
    (c) => c.completedAt && c.completedAt >= dayStart && c.completedAt < dayEnd
  );

  // Only notes edited on this day go into the day's commit, so each commit stays incremental.
  const optedInNotes = await db
    .select()
    .from(learningNotes)
    .where(
      and(
        eq(learningNotes.userId, ctx.userId),
        eq(learningNotes.publishToGithub, true),
        isNull(learningNotes.deletedAt),
        gte(learningNotes.updatedAt, dayStart),
        lt(learningNotes.updatedAt, dayEnd)
      )
    );

  const completedTasks = await db
    .select()
    .from(projectTasks)
    .where(
      and(
        eq(projectTasks.userId, ctx.userId),
        eq(projectTasks.isCompleted, true),
        gte(projectTasks.completedAt, dayStart),
        lt(projectTasks.completedAt, dayEnd)
      )
    );

  // Attempt to read existing README so custom content outside markers is preserved
  let existingReadme: string | null = null;
  try {
    const { octokit } = await getAuthenticatedOctokit(ctx);
    const readmePath = repo.baseFolder ? `${repo.baseFolder.replace(/^\/+|\/+$/g, "")}/README.md` : "README.md";
    const { data } = await octokit.repos.getContent({
      owner: repo.owner,
      repo: repo.name,
      path: readmePath,
      ref: repo.branch,
    });
    if (!Array.isArray(data) && data.type === "file" && data.content) {
      existingReadme = Buffer.from(data.content, "base64").toString("utf8");
    }
  } catch {
    existingReadme = null;
  }

  const totalStudySeconds = sessions.reduce((acc, s) => acc + computeElapsedSeconds(s), 0);
  const pathNames = new Set<string>();
  for (const s of sessions) {
    if (s.pathId && pathMap.has(s.pathId)) pathNames.add(pathMap.get(s.pathId)!.title);
  }
  for (const c of completedToday) {
    const mod = modMap.get(c.moduleId);
    if (mod && pathMap.has(mod.pathId)) pathNames.add(pathMap.get(mod.pathId)!.title);
  }

  const bundle = compileSyncBundle({
    dateKey: input.dateKey,
    totalStudySeconds,
    learningPaths: Array.from(pathNames),
    completedTopics: completedToday.map((c) => {
      const mod = modMap.get(c.moduleId);
      const path = mod ? pathMap.get(mod.pathId) : undefined;
      return { title: c.title, pathSlug: path?.slug ?? "general" };
    }),
    conceptsLearned: sessions
      .map((s) => s.conceptsLearned)
      .filter((v): v is string => Boolean(v && v.trim())),
    practicalWork: completedTasks.map((t) => `Project task completed: ${t.title}`),
    challenges: sessions
      .map((s) => s.difficulties)
      .filter((v): v is string => Boolean(v && v.trim())),
    keyTakeaways: sessions
      .map((s) => s.sessionNotes)
      .filter((v): v is string => Boolean(v && v.trim())),
    nextSteps: sessions
      .map((s) => s.questions)
      .filter((v): v is string => Boolean(v && v.trim())),
    notes: optedInNotes.map((n) => {
      const chunk = n.chunkId ? chunkMap.get(n.chunkId) : undefined;
      const mod = chunk ? modMap.get(chunk.moduleId) : undefined;
      const path = mod ? pathMap.get(mod.pathId) : undefined;
      return {
        title: n.title,
        contentMarkdown: n.contentMarkdown,
        pathSlug: path?.slug ?? n.category ?? "general",
        publishToGithub: n.publishToGithub,
      };
    }),
    existingReadme,
    baseFolder: repo.baseFolder,
  });

  // Duplicate detection against last successful push for this repo & date
  const [lastSuccess] = await db
    .select()
    .from(githubSyncHistory)
    .where(
      and(
        eq(githubSyncHistory.userId, ctx.userId),
        eq(githubSyncHistory.repositoryId, repo.id),
        eq(githubSyncHistory.status, "SUCCESS")
      )
    )
    .orderBy(desc(githubSyncHistory.createdAt))
    .limit(1);

  return {
    repository: repo,
    dateKey: input.dateKey,
    files: bundle.files,
    contentHash: bundle.contentHash,
    suggestedCommitMessage: bundle.suggestedCommitMessage,
    isDuplicateOfLastSync: lastSuccess?.contentHash === bundle.contentHash,
  };
}

export async function executeAtomicGitHubPush(
  ctx: UserScope,
  input: {
    repositoryId: string;
    dateKey: string;
    commitMessage: string;
    files: SyncFilePayload[];
    allowDuplicate?: boolean;
  }
) {
  const [repo] = await db
    .select()
    .from(githubRepositories)
    .where(and(eq(githubRepositories.id, input.repositoryId), eq(githubRepositories.userId, ctx.userId)));
  if (!repo) throw new NotFoundError("Configured GitHub repository");

  if (input.files.length === 0) {
    throw new AppError("EMPTY_COMMIT", "Select at least one file to push to GitHub.", 400);
  }

  const contentHash = sha256Hex(
    JSON.stringify(
      input.files.map((f) => ({ path: f.path, content: f.content })).sort((a, b) => a.path.localeCompare(b.path))
    )
  );

  if (!input.allowDuplicate) {
    const [lastSuccess] = await db
      .select()
      .from(githubSyncHistory)
      .where(
        and(
          eq(githubSyncHistory.userId, ctx.userId),
          eq(githubSyncHistory.repositoryId, repo.id),
          eq(githubSyncHistory.status, "SUCCESS")
        )
      )
      .orderBy(desc(githubSyncHistory.createdAt))
      .limit(1);

    if (lastSuccess?.contentHash === contentHash) {
      throw new ConflictError(
        "These exact file contents were already pushed in your last commit. Edit the preview or force push."
      );
    }
  }

  // Unique per attempt (the table enforces uniqueness per user). Not derived from content, so a
  // deliberate re-push of identical files is recorded as its own attempt.
  const idempotencyKey = sha256Hex(`${repo.id}:${input.dateKey}:${contentHash}:${randomUUID()}`);

  const [record] = await db
    .insert(githubSyncHistory)
    .values({
      userId: ctx.userId,
      repositoryId: repo.id,
      syncDate: input.dateKey,
      status: "PENDING",
      commitMessage: input.commitMessage,
      contentHash,
      idempotencyKey,
      fileCount: input.files.length,
      filesPayload: input.files,
    })
    .returning();

  let commitSha: string;
  let commitUrl: string;
  try {
    const { octokit } = await getAuthenticatedOctokit(ctx);

    // 1. Get branch HEAD commit & tree
    const { data: refData } = await octokit.git.getRef({
      owner: repo.owner,
      repo: repo.name,
      ref: `heads/${repo.branch}`,
    });
    const latestCommitSha = refData.object.sha;

    const { data: commitData } = await octokit.git.getCommit({
      owner: repo.owner,
      repo: repo.name,
      commit_sha: latestCommitSha,
    });
    const baseTreeSha = commitData.tree.sha;

    // 2. Create blobs for each file (bounded concurrency)
    const treeEntries = await mapWithConcurrency(input.files, BLOB_UPLOAD_CONCURRENCY, async (file) => {
      const { data: blob } = await octokit.git.createBlob({
        owner: repo.owner,
        repo: repo.name,
        content: file.content,
        encoding: "utf-8",
      });
      return {
        path: file.path.replace(/^\/+/, ""),
        mode: "100644" as const,
        type: "blob" as const,
        sha: blob.sha,
      };
    });

    // 3. Create new tree & atomic commit
    const { data: newTree } = await octokit.git.createTree({
      owner: repo.owner,
      repo: repo.name,
      base_tree: baseTreeSha,
      tree: treeEntries,
    });

    // Identical tree means a retry or re-push with nothing new: don't create an empty commit.
    if (newTree.sha === baseTreeSha) {
      throw new ConflictError("Those files already match the latest commit on the branch, so there is nothing to push.");
    }

    const { data: newCommit } = await octokit.git.createCommit({
      owner: repo.owner,
      repo: repo.name,
      message: input.commitMessage,
      tree: newTree.sha,
      parents: [latestCommitSha],
    });

    // 4. Advance branch ref (fast-forward only: GitHub rejects it if the branch moved)
    await octokit.git.updateRef({
      owner: repo.owner,
      repo: repo.name,
      ref: `heads/${repo.branch}`,
      sha: newCommit.sha,
    });

    commitSha = newCommit.sha;
    commitUrl = `https://github.com/${repo.fullName}/commit/${newCommit.sha}`;
  } catch (error) {
    const message = error instanceof Error ? error.message : "GitHub push failed";
    await db
      .update(githubSyncHistory)
      .set({ status: "FAILED", errorMessage: message, updatedAt: new Date() })
      .where(eq(githubSyncHistory.id, record.id));

    if (error instanceof ConflictError) throw error;
    throw new AppError("GITHUB_PUSH_FAILED", `GitHub push failed: ${message}`, 502);
  }

  // The commit is already on GitHub. Recording it must not mark the push as failed.
  const [verified] = await db
    .update(githubSyncHistory)
    .set({ status: "SUCCESS", commitSha, commitUrl, updatedAt: new Date() })
    .where(eq(githubSyncHistory.id, record.id))
    .returning();

  return verified;
}

export async function listSyncHistory(ctx: UserScope) {
  return db
    .select()
    .from(githubSyncHistory)
    .where(eq(githubSyncHistory.userId, ctx.userId))
    .orderBy(desc(githubSyncHistory.createdAt))
    .limit(30);
}

export async function retryFailedSync(ctx: UserScope, syncId: string) {
  const [failed] = await db
    .select()
    .from(githubSyncHistory)
    .where(and(eq(githubSyncHistory.id, syncId), eq(githubSyncHistory.userId, ctx.userId)));

  if (!failed) throw new NotFoundError("Sync history entry");
  return executeAtomicGitHubPush(ctx, {
    repositoryId: failed.repositoryId,
    dateKey: failed.syncDate,
    commitMessage: failed.commitMessage,
    files: failed.filesPayload,
    allowDuplicate: true,
  });
}
