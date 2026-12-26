"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { clientTimeZone, toDateKey } from "@/lib/utils";
import { Button, Card, ProgressBar } from "@/components/ui/primitives";

interface AnalyticsData {
  kpis: {
    dailyMinutes: number;
    weeklyMinutes: number;
    monthlyMinutes: number;
    completedChunks: number;
    pendingChunks: number;
    currentStreak: number;
    avgQuizAccuracy: number;
    consistencyScore: number;
    effectivenessScore: number;
  };
  paths: Array<{ id: string; title: string; progress: { percent: number; completed: number; activeTotal: number } }>;
  heatmap: Array<{ date: string; minutes: number; level: 0 | 1 | 2 | 3 | 4 }>;
  restDays: Array<{ id: string; dateKey: string; reason: string | null }>;
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);

  const reload = async () => {
    setData(await apiFetch<AnalyticsData>("/api/v1/dashboard/summary"));
  };

  useEffect(() => {
    reload().catch(console.error);
  }, []);

  if (!data) return <div className="text-sm text-[var(--text-secondary)]">Loading analytics...</div>;

  const todayKey = toDateKey(new Date(), clientTimeZone());
  const isTodayRest = data.restDays.some((r) => r.dateKey === todayKey);

  const levelColor: Record<number, string> = {
    0: "bg-[var(--bg-elevated)]",
    1: "bg-indigo-900/70",
    2: "bg-indigo-700/80",
    3: "bg-indigo-500",
    4: "bg-emerald-400",
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="text-xs text-[var(--text-secondary)]">Learning Effectiveness</div>
          <div className="mt-1 font-mono-nums text-2xl font-semibold text-emerald-400">
            {data.kpis.effectivenessScore}%
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Consistency + Completion + Retention
          </div>
        </Card>
        <Card>
          <div className="text-xs text-[var(--text-secondary)]">30-Day Consistency</div>
          <div className="mt-1 font-mono-nums text-2xl font-semibold">
            {data.kpis.consistencyScore}%
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Monthly hours: {(data.kpis.monthlyMinutes / 60).toFixed(1)}h
          </div>
        </Card>
        <Card>
          <div className="text-xs text-[var(--text-secondary)]">Quiz Accuracy</div>
          <div className="mt-1 font-mono-nums text-2xl font-semibold">
            {data.kpis.avgQuizAccuracy}%
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Average across recent assessments
          </div>
        </Card>
        <Card>
          <div className="text-xs text-[var(--text-secondary)]">Guilt-Free Streak</div>
          <div className="mt-1 font-mono-nums text-2xl font-semibold">
            {data.kpis.currentStreak} days
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="mt-2 w-full"
            onClick={async () => {
              await apiFetch("/api/v1/habits/rest-days", {
                method: "POST",
                body: JSON.stringify({ dateKey: todayKey }),
              });
              await reload();
            }}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {isTodayRest ? "Remove Rest Day (Today)" : "Mark Today as Rest Day"}
          </Button>
        </Card>
      </div>

      {/* 26-Week Activity Heatmap */}
      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Learning Activity Heatmap (Last 26 Weeks)</h2>
          <span className="text-xs text-[var(--text-secondary)]">Less → More study minutes</span>
        </div>
        <div className="grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto pb-2">
          {data.heatmap.map((cell) => (
            <div
              key={cell.date}
              title={`${cell.date}: ${cell.minutes} minutes`}
              className={`h-3.5 w-3.5 rounded-[2px] ${levelColor[cell.level]}`}
            />
          ))}
        </div>
      </Card>

      {/* Path Distribution */}
      <Card>
        <h2 className="mb-4 text-sm font-semibold">Learning Path Progress Breakdown</h2>
        <div className="space-y-3">
          {data.paths.map((p) => (
            <div key={p.id} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-medium">{p.title}</span>
                <span className="font-mono-nums text-[var(--text-secondary)]">
                  {p.progress.completed}/{p.progress.activeTotal} ({p.progress.percent}%)
                </span>
              </div>
              <ProgressBar percent={p.progress.percent} />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
