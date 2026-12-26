"use client";

import React, { useEffect, useState } from "react";
import { Download, Calendar, Save } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Button, Card, Input } from "@/components/ui/primitives";

export default function SettingsPage() {
  const [dailyTarget, setDailyTarget] = useState(90);
  const [weeklyTarget, setWeeklyTarget] = useState(600);
  const [monthlyChunks, setMonthlyChunks] = useState(15);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    apiFetch<{
      targets: {
        dailyTargetMinutes: number;
        weeklyTargetMinutes: number;
        monthlyChunkTarget: number;
      };
    }>("/api/v1/dashboard/summary")
      .then((res) => {
        setDailyTarget(res.targets.dailyTargetMinutes);
        setWeeklyTarget(res.targets.weeklyTargetMinutes);
        setMonthlyChunks(res.targets.monthlyChunkTarget);
      })
      .catch(console.error);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/v1/habits/settings", {
      method: "PATCH",
      body: JSON.stringify({
        dailyTargetMinutes: dailyTarget,
        weeklyTargetMinutes: weeklyTarget,
        monthlyChunkTarget: monthlyChunks,
      }),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="max-w-2xl space-y-6">
      <Card>
        <h2 className="mb-4 text-sm font-semibold">Learning Targets & Sustainable Pace</h2>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                Daily Target (mins)
              </label>
              <Input
                type="number"
                min={10}
                value={dailyTarget}
                onChange={(e) => setDailyTarget(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                Weekly Target (mins)
              </label>
              <Input
                type="number"
                min={30}
                value={weeklyTarget}
                onChange={(e) => setWeeklyTarget(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                Monthly Chunks
              </label>
              <Input
                type="number"
                min={1}
                value={monthlyChunks}
                onChange={(e) => setMonthlyChunks(Number(e.target.value))}
              />
            </div>
          </div>
          <Button type="submit" size="sm">
            <Save className="h-3.5 w-3.5" />
            {saved ? "Targets Saved" : "Save Preferences"}
          </Button>
        </form>
      </Card>

      <Card className="space-y-4">
        <div>
          <h2 className="text-sm font-semibold">Data Ownership, Backup & Calendar Integration</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Your data lives in standard PostgreSQL tables. Export your entire workspace or subscribe
            to deadlines & revisions in Apple Calendar / Google Calendar.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a href="/api/v1/export/json">
            <Button variant="secondary" size="sm" type="button">
              <Download className="h-3.5 w-3.5" />
              Export Full JSON Backup
            </Button>
          </a>
          <a href="/api/v1/export/ics">
            <Button variant="secondary" size="sm" type="button">
              <Calendar className="h-3.5 w-3.5" />
              Export Study & Revision Schedule (.ics)
            </Button>
          </a>
        </div>
      </Card>
    </div>
  );
}
