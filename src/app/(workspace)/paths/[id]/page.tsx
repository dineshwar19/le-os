"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Plus,
  ArrowUp,
  ArrowDown,
  CheckSquare,
  Square,
  Sparkles,
  Play,
  Link2,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Button, Card, Input, ProgressBar, StatusBadge, Textarea } from "@/components/ui/primitives";

interface Activity {
  id: string;
  title: string;
  isCompleted: boolean;
}

interface ChunkNode {
  id: string;
  moduleId: string;
  title: string;
  description: string | null;
  learningObjectives: string | null;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "NEEDS_REVISION" | "ON_HOLD";
  priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  estimatedMinutes: number | null;
  progressPercent: number;
  activities: Activity[];
  prerequisites: Array<{ id: string; title: string; status: string }>;
}

interface ModuleNode {
  id: string;
  title: string;
  description: string | null;
  chunks: ChunkNode[];
  progress: { percent: number; completed: number; activeTotal: number };
}

interface PathTree {
  id: string;
  title: string;
  description: string | null;
  modules: ModuleNode[];
  progress: { percent: number; completed: number; activeTotal: number; onHold: number };
}

export default function RoadmapWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [tree, setTree] = useState<PathTree | null>(null);
  const [selectedChunkId, setSelectedChunkId] = useState<string | null>(null);
  const [newModuleTitle, setNewModuleTitle] = useState("");
  const [newChunkTitles, setNewChunkTitles] = useState<Record<string, string>>({});
  const [newActivity, setNewActivity] = useState("");
  const [prereqId, setPrereqId] = useState("");
  const [aiBreakdown, setAiBreakdown] = useState<Array<{ title: string; actionableTask: string }> | null>(
    null
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadTree = async () => {
    const data = await apiFetch<PathTree>(`/api/v1/paths/${id}`);
    setTree(data);
    if (!selectedChunkId) {
      const firstChunk = data.modules.flatMap((m) => m.chunks)[0];
      if (firstChunk) setSelectedChunkId(firstChunk.id);
    }
  };

  useEffect(() => {
    // Reload when the path changes; `loadTree` closes over `id` and is intentionally not a dependency.
    loadTree().catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!tree) return <div className="text-sm text-[var(--text-secondary)]">Loading roadmap...</div>;

  const allChunks = tree.modules.flatMap((m) => m.chunks);
  const selectedChunk = allChunks.find((c) => c.id === selectedChunkId) ?? null;

  const handleAddModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newModuleTitle.trim()) return;
    await apiFetch(`/api/v1/paths/${tree.id}/modules`, {
      method: "POST",
      body: JSON.stringify({ title: newModuleTitle }),
    });
    setNewModuleTitle("");
    await loadTree();
  };

  const handleMoveModule = async (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= tree.modules.length) return;
    const ids = tree.modules.map((m) => m.id);
    [ids[idx], ids[target]] = [ids[target], ids[idx]];
    await apiFetch("/api/v1/modules/reorder", {
      method: "PATCH",
      body: JSON.stringify({ orderedIds: ids }),
    });
    await loadTree();
  };

  const handleAddChunk = async (moduleId: string) => {
    const title = (newChunkTitles[moduleId] ?? "").trim();
    if (!title) return;
    const created = await apiFetch<{ id: string }>(`/api/v1/modules/${moduleId}/chunks`, {
      method: "POST",
      body: JSON.stringify({ title }),
    });
    setNewChunkTitles((prev) => ({ ...prev, [moduleId]: "" }));
    setSelectedChunkId(created.id);
    await loadTree();
  };

  const handleUpdateChunk = async (patch: Record<string, unknown>) => {
    if (!selectedChunk) return;
    await apiFetch(`/api/v1/chunks/${selectedChunk.id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    await loadTree();
  };

  const handleAddActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChunk || !newActivity.trim()) return;
    await apiFetch(`/api/v1/chunks/${selectedChunk.id}/activities`, {
      method: "POST",
      body: JSON.stringify({ title: newActivity }),
    });
    setNewActivity("");
    await loadTree();
  };

  const handleAddDependency = async () => {
    if (!selectedChunk || !prereqId) return;
    try {
      setStatusMessage(null);
      await apiFetch(`/api/v1/chunks/${selectedChunk.id}/dependencies`, {
        method: "POST",
        body: JSON.stringify({ prerequisiteChunkId: prereqId }),
      });
      setPrereqId("");
      await loadTree();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Could not link dependency");
    }
  };

  const handleAiBreakdown = async () => {
    if (!selectedChunk) return;
    try {
      setStatusMessage("Asking Gemini to break down topic...");
      const res = await apiFetch<{ draft: { subtopics: Array<{ title: string; actionableTask: string }> } }>(
        `/api/v1/ai/chunks/${selectedChunk.id}/breakdown`,
        { method: "POST" }
      );
      setAiBreakdown(res.draft.subtopics);
      setStatusMessage(null);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "AI breakdown failed");
    }
  };

  const handleStartSession = async () => {
    if (!selectedChunk) return;
    await apiFetch("/api/v1/sessions/start", {
      method: "POST",
      body: JSON.stringify({ pathId: tree.id, chunkId: selectedChunk.id }),
    }).catch(() => {});
    router.push("/sessions");
  };

  return (
    <div className="space-y-5">
      {/* Header Summary */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold">{tree.title}</h1>
            {tree.description && (
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{tree.description}</p>
            )}
          </div>
          <div className="w-56">
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-[var(--text-secondary)]">
                {tree.progress.completed}/{tree.progress.activeTotal} completed
              </span>
              <span className="font-mono-nums font-semibold">{tree.progress.percent}%</span>
            </div>
            <ProgressBar percent={tree.progress.percent} />
          </div>
        </div>
      </Card>

      {/* 2-Pane Roadmap Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Pane: Modules -> Chunks Tree */}
        <div className="space-y-4 lg:col-span-5">
          {tree.modules.map((mod, idx) => (
            <Card key={mod.id} className="p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">{mod.title}</div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    {mod.progress.completed}/{mod.progress.activeTotal} chunks · {mod.progress.percent}%
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleMoveModule(idx, -1)}
                    disabled={idx === 0}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleMoveModule(idx, 1)}
                    disabled={idx === tree.modules.length - 1}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="space-y-1">
                {mod.chunks.map((chunk) => (
                  <button
                    key={chunk.id}
                    onClick={() => {
                      setSelectedChunkId(chunk.id);
                      setAiBreakdown(null);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                      chunk.id === selectedChunkId
                        ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)]"
                        : "border-transparent bg-[var(--bg-canvas)] hover:border-[var(--border-subtle)]"
                    }`}
                  >
                    <span className="truncate font-medium">{chunk.title}</span>
                    <StatusBadge status={chunk.status} />
                  </button>
                ))}
              </div>

              <div className="mt-2.5 flex gap-1.5">
                <Input
                  placeholder="+ Add learning chunk..."
                  value={newChunkTitles[mod.id] ?? ""}
                  onChange={(e) =>
                    setNewChunkTitles((prev) => ({ ...prev, [mod.id]: e.target.value }))
                  }
                  onKeyDown={(e) => e.key === "Enter" && handleAddChunk(mod.id)}
                  className="py-1 text-xs"
                />
                <Button size="sm" variant="secondary" onClick={() => handleAddChunk(mod.id)}>
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          ))}

          <form onSubmit={handleAddModule} className="flex gap-2">
            <Input
              placeholder="New module title (e.g., Caching & Scalability)"
              value={newModuleTitle}
              onChange={(e) => setNewModuleTitle(e.target.value)}
            />
            <Button type="submit" size="sm">
              Add Module
            </Button>
          </form>
        </div>

        {/* Right Pane: Chunk Detail Inspector */}
        <div className="lg:col-span-7">
          {selectedChunk ? (
            <Card className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
                <div>
                  <h2 className="text-base font-semibold">{selectedChunk.title}</h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Chunk Progress: {selectedChunk.progressPercent}%
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedChunk.status}
                    onChange={(e) => handleUpdateChunk({ status: e.target.value })}
                    className="rounded-md border bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
                  >
                    <option value="NOT_STARTED">Not Started</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="NEEDS_REVISION">Needs Revision</option>
                    <option value="ON_HOLD">On Hold</option>
                  </select>
                  <Button size="sm" onClick={handleStartSession}>
                    <Play className="h-3.5 w-3.5" />
                    Study Now
                  </Button>
                  <Button size="sm" variant="secondary" onClick={handleAiBreakdown}>
                    <Sparkles className="h-3.5 w-3.5" />
                    AI Breakdown
                  </Button>
                </div>
              </div>

              {statusMessage && (
                <div className="rounded border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-300">
                  {statusMessage}
                </div>
              )}

              {/* Objectives */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Learning Objectives & Description
                </label>
                <Textarea
                  rows={3}
                  defaultValue={selectedChunk.learningObjectives ?? ""}
                  key={selectedChunk.id}
                  onBlur={(e) => handleUpdateChunk({ learningObjectives: e.target.value })}
                  placeholder="What should you be able to explain or build after finishing this chunk?"
                />
              </div>

              {/* Activities Checklist */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Learning Activities
                </h3>
                <div className="space-y-1.5">
                  {selectedChunk.activities.map((act) => (
                    <button
                      key={act.id}
                      onClick={async () => {
                        await apiFetch(`/api/v1/chunks/${selectedChunk.id}/activities`, {
                          method: "PATCH",
                          body: JSON.stringify({ activityId: act.id, isCompleted: !act.isCompleted }),
                        });
                        await loadTree();
                      }}
                      className="flex w-full items-center gap-2 rounded border bg-[var(--bg-canvas)] px-3 py-2 text-left text-xs cursor-pointer"
                    >
                      {act.isCompleted ? (
                        <CheckSquare className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Square className="h-4 w-4 text-[var(--text-secondary)]" />
                      )}
                      <span className={act.isCompleted ? "line-through text-[var(--text-secondary)]" : ""}>
                        {act.title}
                      </span>
                    </button>
                  ))}
                </div>
                <form onSubmit={handleAddActivity} className="flex gap-2">
                  <Input
                    placeholder="Add hands-on activity..."
                    value={newActivity}
                    onChange={(e) => setNewActivity(e.target.value)}
                    className="text-xs"
                  />
                  <Button type="submit" size="sm" variant="secondary">
                    Add
                  </Button>
                </form>
              </div>

              {/* AI Breakdown Draft Suggestions */}
              {aiBreakdown && (
                <div className="space-y-2 rounded-md border border-[var(--accent-primary)]/40 bg-[var(--bg-canvas)] p-3">
                  <div className="text-xs font-semibold text-[var(--accent-primary)]">
                    Gemini Topic Breakdown (Draft — click to add as activity)
                  </div>
                  {aiBreakdown.map((sub, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 text-xs">
                      <span>
                        <strong>{sub.title}:</strong> {sub.actionableTask}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          await apiFetch(`/api/v1/chunks/${selectedChunk.id}/activities`, {
                            method: "POST",
                            body: JSON.stringify({ title: `${sub.title} — ${sub.actionableTask}` }),
                          });
                          await loadTree();
                        }}
                      >
                        Add
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {/* Prerequisite Dependencies */}
              <div className="space-y-2 border-t pt-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  <Link2 className="h-3.5 w-3.5" />
                  Prerequisites (DAG Validated)
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedChunk.prerequisites.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1.5 rounded border bg-[var(--bg-elevated)] px-2 py-1 text-xs"
                    >
                      {p.title}
                      <button
                        onClick={async () => {
                          await apiFetch(`/api/v1/chunks/${selectedChunk.id}/dependencies`, {
                            method: "DELETE",
                            body: JSON.stringify({ prerequisiteChunkId: p.id }),
                          });
                          await loadTree();
                        }}
                        className="text-[var(--text-secondary)] hover:text-red-400"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <select
                    value={prereqId}
                    onChange={(e) => setPrereqId(e.target.value)}
                    className="flex-1 rounded-md border bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Select prerequisite chunk...</option>
                    {allChunks
                      .filter((c) => c.id !== selectedChunk.id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                  </select>
                  <Button size="sm" variant="secondary" onClick={handleAddDependency}>
                    Link Prerequisite
                  </Button>
                </div>
              </div>
            </Card>
          ) : (
            <Card className="text-sm text-[var(--text-secondary)]">
              Add a module and select a learning chunk to inspect objectives, activities, and
              prerequisites.
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
