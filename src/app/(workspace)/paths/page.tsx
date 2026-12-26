"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Trash2, ArrowUpRight, Target } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Button, Card, Input, ProgressBar, Textarea } from "@/components/ui/primitives";

interface Goal {
  id: string;
  title: string;
  description: string | null;
}

interface PathSummary {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  moduleCount: number;
  progress: { percent: number; completed: number; activeTotal: number; onHold: number };
  nextChunk: { id: string; title: string } | null;
}

export default function LearningPathsPage() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [paths, setPaths] = useState<PathSummary[]>([]);
  const [goalTitle, setGoalTitle] = useState("");
  const [pathTitle, setPathTitle] = useState("");
  const [pathDesc, setPathDesc] = useState("");
  const [selectedGoalId, setSelectedGoalId] = useState<string>("");
  const [priority, setPriority] = useState<"LOW" | "MEDIUM" | "HIGH" | "CRITICAL">("HIGH");

  const reload = async () => {
    const [g, p] = await Promise.all([
      apiFetch<Goal[]>("/api/v1/goals"),
      apiFetch<PathSummary[]>("/api/v1/paths"),
    ]);
    setGoals(g);
    setPaths(p);
  };

  useEffect(() => {
    reload().catch(console.error);
  }, []);

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    await apiFetch("/api/v1/goals", {
      method: "POST",
      body: JSON.stringify({ title: goalTitle }),
    });
    setGoalTitle("");
    await reload();
  };

  const handleCreatePath = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pathTitle.trim()) return;
    await apiFetch("/api/v1/paths", {
      method: "POST",
      body: JSON.stringify({
        title: pathTitle,
        description: pathDesc,
        goalId: selectedGoalId || null,
        priority,
      }),
    });
    setPathTitle("");
    setPathDesc("");
    await reload();
  };

  const handleDeletePath = async (id: string) => {
    await apiFetch(`/api/v1/paths/${id}`, { method: "DELETE" });
    await reload();
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Create Learning Path */}
        <Card className="lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold">Create Custom Learning Path</h2>
          <form onSubmit={handleCreatePath} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                placeholder="Path title (e.g., Distributed Systems Roadmap)"
                value={pathTitle}
                onChange={(e) => setPathTitle(e.target.value)}
                required
              />
              <div className="flex gap-2">
                <select
                  value={selectedGoalId}
                  onChange={(e) => setSelectedGoalId(e.target.value)}
                  className="flex-1 rounded-md border bg-[var(--bg-canvas)] px-3 py-2 text-sm"
                >
                  <option value="">No linked goal</option>
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
                </select>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as typeof priority)}
                  className="rounded-md border bg-[var(--bg-canvas)] px-2.5 py-2 text-sm"
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="CRITICAL">Critical</option>
                </select>
              </div>
            </div>
            <Textarea
              rows={2}
              placeholder="Outcome & scope description..."
              value={pathDesc}
              onChange={(e) => setPathDesc(e.target.value)}
            />
            <div className="flex items-center justify-between">
              <Link href="/ai" className="text-xs text-[var(--accent-primary)] hover:underline">
                Or generate a draft roadmap with Gemini AI →
              </Link>
              <Button type="submit" size="sm">
                <Plus className="h-3.5 w-3.5" />
                Create Path
              </Button>
            </div>
          </form>
        </Card>

        {/* High-Level Learning Goals */}
        <Card>
          <div className="mb-3 flex items-center gap-2">
            <Target className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-sm font-semibold">Learning Goals</h2>
          </div>
          <form onSubmit={handleCreateGoal} className="mb-3 flex gap-2">
            <Input
              placeholder="New goal..."
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
            />
            <Button type="submit" size="sm" variant="secondary">
              Add
            </Button>
          </form>
          <div className="space-y-1.5">
            {goals.map((g) => (
              <div
                key={g.id}
                className="flex items-center justify-between rounded border bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
              >
                <span className="truncate">{g.title}</span>
                <button
                  onClick={async () => {
                    await apiFetch(`/api/v1/goals/${g.id}`, { method: "DELETE" });
                    await reload();
                  }}
                  className="text-[var(--text-secondary)] hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Paths Grid */}
      <div className="grid gap-4 md:grid-cols-2">
        {paths.map((path) => (
          <Card key={path.id} className="flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                    {path.priority}
                  </span>
                  <h3 className="mt-1.5 text-base font-semibold">{path.title}</h3>
                </div>
                <button
                  onClick={() => handleDeletePath(path.id)}
                  className="text-[var(--text-secondary)] hover:text-red-400"
                  title="Archive path"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              {path.description && (
                <p className="mt-1.5 text-xs text-[var(--text-secondary)]">{path.description}</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                <span>
                  {path.moduleCount} modules · {path.progress.completed}/{path.progress.activeTotal}{" "}
                  chunks
                </span>
                <span className="font-mono-nums font-medium text-[var(--text-primary)]">
                  {path.progress.percent}%
                </span>
              </div>
              <ProgressBar percent={path.progress.percent} />
              <div className="flex items-center justify-between pt-2">
                <span className="truncate text-xs text-[var(--text-secondary)]">
                  Next: {path.nextChunk?.title ?? "Add chunks"}
                </span>
                <Link href={`/paths/${path.id}`}>
                  <Button size="sm" variant="secondary">
                    Open Roadmap
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
