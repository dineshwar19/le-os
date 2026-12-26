export type ChunkStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "NEEDS_REVISION"
  | "ON_HOLD";

export interface ActivityLike {
  isCompleted: boolean;
}

export interface ChunkLike {
  status: ChunkStatus;
  activities?: ActivityLike[];
}

export interface ProgressStats {
  percent: number;
  completed: number;
  activeTotal: number;
  onHold: number;
}

export function calculateChunkProgress(chunk: ChunkLike): number {
  if (chunk.status === "COMPLETED") return 100;
  if (chunk.status === "NOT_STARTED" || chunk.status === "ON_HOLD") return 0;

  const acts = chunk.activities ?? [];
  if (acts.length > 0) {
    const done = acts.filter((a) => a.isCompleted).length;
    return Math.round((done / acts.length) * 100);
  }
  return 50;
}

export function calculateModuleProgress(chunks: ChunkLike[]): ProgressStats {
  const onHold = chunks.filter((c) => c.status === "ON_HOLD").length;
  const active = chunks.filter((c) => c.status !== "ON_HOLD");
  const completed = active.filter((c) => c.status === "COMPLETED").length;

  if (active.length === 0) {
    return { percent: 0, completed: 0, activeTotal: 0, onHold };
  }

  const totalScore = active.reduce((acc, chunk) => acc + calculateChunkProgress(chunk), 0);
  return {
    percent: Math.round(totalScore / active.length),
    completed,
    activeTotal: active.length,
    onHold,
  };
}

export function calculatePathProgress(modules: { chunks: ChunkLike[] }[]): ProgressStats {
  const allChunks = modules.flatMap((m) => m.chunks);
  return calculateModuleProgress(allChunks);
}

/**
 * Checks if adding directed edge (chunkId -> prerequisiteChunkId) creates a cycle.
 */
export function wouldCreateCycle(
  existingEdges: Array<{ chunkId: string; prerequisiteChunkId: string }>,
  chunkId: string,
  prerequisiteChunkId: string
): boolean {
  if (chunkId === prerequisiteChunkId) return true;

  const adj = new Map<string, string[]>();
  for (const edge of existingEdges) {
    const list = adj.get(edge.chunkId) ?? [];
    list.push(edge.prerequisiteChunkId);
    adj.set(edge.chunkId, list);
  }

  // If prerequisiteChunkId can already reach chunkId, adding chunkId -> prerequisiteChunkId creates a cycle
  const visited = new Set<string>();
  const stack = [prerequisiteChunkId];

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === chunkId) return true;
    if (visited.has(current)) continue;
    visited.add(current);

    const neighbors = adj.get(current) ?? [];
    for (const next of neighbors) {
      if (!visited.has(next)) stack.push(next);
    }
  }

  return false;
}
