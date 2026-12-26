"use client";

import React, { useEffect, useState } from "react";
import { Plus, CheckSquare, Square, ExternalLink } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Button, Card, Input, ProgressBar, StatusBadge, Textarea } from "@/components/ui/primitives";

interface ProjectItem {
  id: string;
  title: string;
  description: string | null;
  status: string;
  githubRepoUrl: string | null;
  technicalChallenges: string | null;
  architecturalDecisions: string | null;
  progressPercent: number;
  tasks: Array<{ id: string; milestone: string | null; title: string; isCompleted: boolean }>;
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [title, setTitle] = useState("");
  const [repoUrl, setRepoUrl] = useState("");
  const [adr, setAdr] = useState("");
  const [challenges, setChallenges] = useState("");
  const [taskInputs, setTaskInputs] = useState<Record<string, string>>({});

  const reload = async () => {
    setProjects(await apiFetch<ProjectItem[]>("/api/v1/projects"));
  };

  useEffect(() => {
    reload().catch(console.error);
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/v1/projects", {
      method: "POST",
      body: JSON.stringify({
        title,
        githubRepoUrl: repoUrl || null,
        architecturalDecisions: adr || null,
        technicalChallenges: challenges || null,
      }),
    });
    setTitle("");
    setRepoUrl("");
    setAdr("");
    setChallenges("");
    await reload();
  };

  return (
    <div className="space-y-6">
      <Card>
        <h2 className="mb-3 text-sm font-semibold">New Practical Engineering Project</h2>
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              placeholder="Project title (e.g., Distributed Rate Limiter)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <Input
              placeholder="GitHub repo URL (optional)"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Textarea
              rows={2}
              placeholder="Architectural decisions (ADRs)..."
              value={adr}
              onChange={(e) => setAdr(e.target.value)}
            />
            <Textarea
              rows={2}
              placeholder="Technical challenges & trade-offs..."
              value={challenges}
              onChange={(e) => setChallenges(e.target.value)}
            />
          </div>
          <Button type="submit" size="sm">
            <Plus className="h-3.5 w-3.5" />
            Create Project
          </Button>
        </form>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {projects.map((p) => (
          <Card key={p.id} className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold">{p.title}</h3>
                {p.githubRepoUrl && (
                  <a
                    href={p.githubRepoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-0.5 inline-flex items-center gap-1 text-xs text-[var(--accent-primary)] hover:underline"
                  >
                    Repository <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <StatusBadge status={p.status} />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                <span>Implementation Progress</span>
                <span className="font-mono-nums">{p.progressPercent}%</span>
              </div>
              <ProgressBar percent={p.progressPercent} />
            </div>

            {p.architecturalDecisions && (
              <div className="rounded border bg-[var(--bg-canvas)] p-2.5 text-xs">
                <strong className="text-[var(--text-secondary)]">ADR: </strong>
                {p.architecturalDecisions}
              </div>
            )}

            <div className="space-y-1.5">
              {p.tasks.map((t) => (
                <button
                  key={t.id}
                  onClick={async () => {
                    await apiFetch(`/api/v1/projects/${p.id}/tasks`, {
                      method: "PATCH",
                      body: JSON.stringify({ taskId: t.id, isCompleted: !t.isCompleted }),
                    });
                    await reload();
                  }}
                  className="flex w-full items-center gap-2 rounded border bg-[var(--bg-canvas)] px-2.5 py-1.5 text-left text-xs cursor-pointer"
                >
                  {t.isCompleted ? (
                    <CheckSquare className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Square className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  )}
                  <span className={t.isCompleted ? "line-through text-[var(--text-secondary)]" : ""}>
                    {t.title}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex gap-1.5">
              <Input
                placeholder="+ Add implementation task..."
                value={taskInputs[p.id] ?? ""}
                onChange={(e) => setTaskInputs((prev) => ({ ...prev, [p.id]: e.target.value }))}
                className="py-1 text-xs"
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  const text = (taskInputs[p.id] ?? "").trim();
                  if (!text) return;
                  await apiFetch(`/api/v1/projects/${p.id}/tasks`, {
                    method: "POST",
                    body: JSON.stringify({ title: text }),
                  });
                  setTaskInputs((prev) => ({ ...prev, [p.id]: "" }));
                  await reload();
                }}
              >
                Add
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
