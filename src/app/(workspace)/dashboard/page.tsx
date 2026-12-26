"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Flame, Layers, Clock, CheckCircle2, RotateCcw } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Button, Card, ProgressBar, StatusBadge } from "@/components/ui/primitives";

interface DashboardData {
  kpis: {
    activePathsCount: number;
    overallProgressPercent: number;
    dailyMinutes: number;
    weeklyMinutes: number;
    completedChunks: number;
    pendingChunks: number;
    currentStreak: number;
    dueFlashcardsCount: number;
    dueTopicsCount: number;
    effectivenessScore: number;
  };
  targets: {
    dailyTargetMinutes: number;
    weeklyTargetMinutes: number;
  };
  continueLearning: {
    pathId: string;
    pathTitle: string;
    progressPercent: number;
    nextChunk: { id: string; title: string; status: string } | null;
  } | null;
  paths: Array<{
    id: string;
    title: string;
    progress: { percent: number; completed: number; activeTotal: number };
    nextChunk: { id: string; title: string } | null;
  }>;
  goals: Array<{ id: string; title: string; description: string | null }>;
  recentTopics: Array<{ id: string; title: string; status: string }>;
  weeklyChart: Array<{ date: string; label: string; minutes: number; isRestDay: boolean }>;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<DashboardData>("/api/v1/dashboard/summary")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <Card className="text-sm text-red-400">Failed to load dashboard: {error}</Card>;
  if (!data) return <div className="text-sm text-[var(--text-secondary)]">Loading LE OS...</div>;

  const maxWeeklyMins = Math.max(60, ...data.weeklyChart.map((d) => d.minutes));

  return (
    <div className="space-y-6">
      {/* Continue Learning Hero Strip */}
      <Card className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-[var(--accent-primary)]">
            Continue Learning
          </div>
          {data.continueLearning ? (
            <>
              <h1 className="mt-1 text-lg font-semibold">{data.continueLearning.pathTitle}</h1>
              <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
                Next up:{" "}
                <span className="text-[var(--text-primary)]">
                  {data.continueLearning.nextChunk?.title ?? "All chunks completed"}
                </span>{" "}
                · {data.continueLearning.progressPercent}% complete
              </p>
            </>
          ) : (
            <>
              <h1 className="mt-1 text-lg font-semibold">Start your first Learning Path</h1>
              <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
                Create a custom roadmap or draft one with Gemini AI.
              </p>
            </>
          )}
        </div>
        <Link href={data.continueLearning ? `/paths/${data.continueLearning.pathId}` : "/paths"}>
          <Button>
            Continue Learning
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </Card>

      {/* 4-Column KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Active Paths</span>
            <Layers className="h-4 w-4" />
          </div>
          <div className="mt-2 font-mono-nums text-2xl font-semibold">
            {data.kpis.activePathsCount}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <ProgressBar percent={data.kpis.overallProgressPercent} />
            <span className="font-mono-nums">{data.kpis.overallProgressPercent}%</span>
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Study Time (Today / Week)</span>
            <Clock className="h-4 w-4" />
          </div>
          <div className="mt-2 font-mono-nums text-2xl font-semibold">
            {(data.kpis.dailyMinutes / 60).toFixed(1)}h{" "}
            <span className="text-sm font-normal text-[var(--text-secondary)]">
              / {(data.kpis.weeklyMinutes / 60).toFixed(1)}h
            </span>
          </div>
          <div className="mt-2 text-xs text-[var(--text-secondary)]">
            Weekly target: {(data.targets.weeklyTargetMinutes / 60).toFixed(1)}h
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Chunks Completed</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono-nums text-2xl font-semibold">
            {data.kpis.completedChunks}{" "}
            <span className="text-sm font-normal text-[var(--text-secondary)]">
              / {data.kpis.completedChunks + data.kpis.pendingChunks}
            </span>
          </div>
          <div className="mt-2 text-xs text-[var(--text-secondary)]">
            {data.kpis.pendingChunks} pending chunks
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Learning Streak</span>
            <Flame className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono-nums text-2xl font-semibold">
            {data.kpis.currentStreak} <span className="text-sm font-normal">days</span>
          </div>
          <div className="mt-2 text-xs text-[var(--text-secondary)]">
            Effectiveness score: {data.kpis.effectivenessScore}%
          </div>
        </Card>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Weekly Activity Bar Chart */}
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Weekly Study Activity</h2>
              <span className="text-xs text-[var(--text-secondary)]">Minutes per day</span>
            </div>
            <div className="flex h-36 items-end gap-3 pt-4">
              {data.weeklyChart.map((bar) => (
                <div key={bar.date} className="flex flex-1 flex-col items-center gap-1.5">
                  <div className="font-mono-nums text-[10px] text-[var(--text-secondary)]">
                    {bar.minutes > 0 ? `${bar.minutes}m` : bar.isRestDay ? "Rest" : "—"}
                  </div>
                  <div className="flex h-24 w-full items-end rounded bg-[var(--bg-elevated)] p-0.5">
                    <div
                      className="w-full rounded-sm transition-all"
                      style={{
                        height: `${Math.max(4, Math.round((bar.minutes / maxWeeklyMins) * 100))}%`,
                        backgroundColor: bar.isRestDay
                          ? "var(--status-done)"
                          : bar.minutes > 0
                            ? "var(--accent-primary)"
                            : "transparent",
                      }}
                    />
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">{bar.label}</div>
                </div>
              ))}
            </div>
          </Card>

          {/* Active Learning Paths */}
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Active Learning Paths</h2>
              <Link href="/paths" className="text-xs text-[var(--accent-primary)] hover:underline">
                Manage all
              </Link>
            </div>
            {data.paths.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                No learning paths yet. Create one in Learning Paths.
              </p>
            ) : (
              <div className="space-y-3">
                {data.paths.map((p) => (
                  <Link
                    key={p.id}
                    href={`/paths/${p.id}`}
                    className="block rounded-md border bg-[var(--bg-canvas)] p-3 hover:border-[var(--accent-primary)]/60"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{p.title}</span>
                      <span className="font-mono-nums text-xs text-[var(--text-secondary)]">
                        {p.progress.completed}/{p.progress.activeTotal} chunks · {p.progress.percent}%
                      </span>
                    </div>
                    <ProgressBar percent={p.progress.percent} className="mt-2" />
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right Sidebar Column */}
        <div className="space-y-6">
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Upcoming Revisions</h2>
              <RotateCcw className="h-4 w-4 text-amber-400" />
            </div>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Due flashcards</span>
                <span className="font-mono-nums font-medium">{data.kpis.dueFlashcardsCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Topics due for review</span>
                <span className="font-mono-nums font-medium">{data.kpis.dueTopicsCount}</span>
              </div>
            </div>
            <Link href="/revisions" className="mt-4 block">
              <Button variant="secondary" size="sm" className="w-full">
                Open Revision Center
              </Button>
            </Link>
          </Card>

          <Card>
            <h2 className="mb-3 text-sm font-semibold">Recently Accessed Topics</h2>
            {data.recentTopics.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">No topics created yet.</p>
            ) : (
              <div className="space-y-2">
                {data.recentTopics.map((topic) => (
                  <div
                    key={topic.id}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate">{topic.title}</span>
                    <StatusBadge status={topic.status} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <h2 className="mb-3 text-sm font-semibold">Active Goals</h2>
            {data.goals.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Define high-level goals in Learning Paths to organize your roadmaps.
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {data.goals.map((g) => (
                  <li key={g.id} className="rounded border bg-[var(--bg-canvas)] p-2">
                    <div className="font-medium">{g.title}</div>
                    {g.description && (
                      <div className="mt-0.5 text-[var(--text-secondary)]">{g.description}</div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
