"use client";

import React, { useEffect, useState } from "react";
import { Play, Pause, Square, RotateCw } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatDuration, formatHours } from "@/lib/utils";
import { Button, Card, StatusBadge, Textarea } from "@/components/ui/primitives";

interface StudySessionItem {
  id: string;
  pathId: string | null;
  chunkId: string | null;
  pathTitle: string | null;
  chunkTitle: string | null;
  status: "ACTIVE" | "PAUSED" | "COMPLETED";
  startedAt: string;
  elapsedSeconds: number;
  sessionNotes: string | null;
  conceptsLearned: string | null;
  difficulties: string | null;
  questions: string | null;
}

interface SessionsResponse {
  activeSession: StudySessionItem | null;
  todaySeconds: number;
  weekSeconds: number;
  sessions: StudySessionItem[];
}

interface ChunkOption {
  id: string;
  title: string;
  pathId: string | null;
  pathTitle: string;
}

export default function StudySessionsPage() {
  const [data, setData] = useState<SessionsResponse | null>(null);
  const [chunks, setChunks] = useState<ChunkOption[]>([]);
  const [selectedChunkId, setSelectedChunkId] = useState("");
  const [displaySeconds, setDisplaySeconds] = useState(0);
  const [sessionNotes, setSessionNotes] = useState("");
  const [conceptsLearned, setConceptsLearned] = useState("");
  const [difficulties, setDifficulties] = useState("");
  const [questions, setQuestions] = useState("");

  const reload = async () => {
    const [sess, ch] = await Promise.all([
      apiFetch<SessionsResponse>("/api/v1/sessions"),
      apiFetch<ChunkOption[]>("/api/v1/chunks"),
    ]);
    setData(sess);
    setChunks(ch);
    if (sess.activeSession) {
      setDisplaySeconds(sess.activeSession.elapsedSeconds);
      setSessionNotes(sess.activeSession.sessionNotes ?? "");
      setConceptsLearned(sess.activeSession.conceptsLearned ?? "");
      setDifficulties(sess.activeSession.difficulties ?? "");
      setQuestions(sess.activeSession.questions ?? "");
    } else {
      setDisplaySeconds(0);
    }
  };

  useEffect(() => {
    reload().catch(console.error);
  }, []);

  useEffect(() => {
    if (data?.activeSession?.status !== "ACTIVE") return;
    const interval = setInterval(() => {
      setDisplaySeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [data?.activeSession?.status]);

  const handleStart = async () => {
    const ch = chunks.find((c) => c.id === selectedChunkId);
    await apiFetch("/api/v1/sessions/start", {
      method: "POST",
      body: JSON.stringify({
        pathId: ch?.pathId ?? null,
        chunkId: ch?.id ?? null,
      }),
    });
    await reload();
  };

  const handlePause = async () => {
    if (!data?.activeSession) return;
    await apiFetch(`/api/v1/sessions/${data.activeSession.id}/pause`, { method: "POST" });
    await reload();
  };

  const handleResume = async () => {
    if (!data?.activeSession) return;
    await apiFetch(`/api/v1/sessions/${data.activeSession.id}/resume`, { method: "POST" });
    await reload();
  };

  const handleStop = async () => {
    if (!data?.activeSession) return;
    await apiFetch(`/api/v1/sessions/${data.activeSession.id}/stop`, {
      method: "POST",
      body: JSON.stringify({ sessionNotes, conceptsLearned, difficulties, questions }),
    });
    setSessionNotes("");
    setConceptsLearned("");
    setDifficulties("");
    setQuestions("");
    await reload();
  };

  return (
    <div className="space-y-6">
      {/* Daily & Weekly Summary */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <div className="text-xs text-[var(--text-secondary)]">Today&apos;s Active Study</div>
          <div className="mt-1 font-mono-nums text-2xl font-semibold">
            {formatHours(data?.todaySeconds ?? 0)}
          </div>
        </Card>
        <Card>
          <div className="text-xs text-[var(--text-secondary)]">Last 7 Days Total</div>
          <div className="mt-1 font-mono-nums text-2xl font-semibold">
            {formatHours(data?.weekSeconds ?? 0)}
          </div>
        </Card>
      </div>

      {/* Focus Timer Card */}
      <Card className="space-y-5 p-6">
        <div className="flex flex-col items-center justify-center gap-4 text-center">
          {!data?.activeSession ? (
            <div className="w-full max-w-md space-y-3">
              <label className="block text-xs text-[var(--text-secondary)]">
                Select Topic Chunk (Optional)
              </label>
              <select
                value={selectedChunkId}
                onChange={(e) => setSelectedChunkId(e.target.value)}
                className="w-full rounded-md border bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              >
                <option value="">General Study Session</option>
                {chunks.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.pathTitle} → {c.title}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="text-xs text-[var(--text-secondary)]">
              Studying:{" "}
              <strong className="text-[var(--text-primary)]">
                {data.activeSession.chunkTitle ?? data.activeSession.pathTitle ?? "General Study"}
              </strong>
            </div>
          )}

          <div className="font-mono-nums text-5xl font-bold tracking-tight">
            {formatDuration(displaySeconds)}
          </div>

          <div className="flex gap-2">
            {!data?.activeSession && (
              <Button onClick={handleStart}>
                <Play className="h-4 w-4" />
                Start Study Session
              </Button>
            )}
            {data?.activeSession?.status === "ACTIVE" && (
              <Button variant="secondary" onClick={handlePause}>
                <Pause className="h-4 w-4" />
                Pause
              </Button>
            )}
            {data?.activeSession?.status === "PAUSED" && (
              <Button onClick={handleResume}>
                <RotateCw className="h-4 w-4" />
                Resume
              </Button>
            )}
            {data?.activeSession && (
              <Button variant="danger" onClick={handleStop}>
                <Square className="h-4 w-4" />
                Finish & Save Session
              </Button>
            )}
          </div>
        </div>

        {/* Reflection Capture Workspace */}
        {data?.activeSession && (
          <div className="grid gap-4 border-t pt-5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Concepts Learned
              </label>
              <Textarea
                rows={3}
                value={conceptsLearned}
                onChange={(e) => setConceptsLearned(e.target.value)}
                placeholder="Key ideas and mental models mastered..."
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Session Notes / Takeaways
              </label>
              <Textarea
                rows={3}
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
                placeholder="Summary of what you practiced or built..."
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Difficulties Encountered
              </label>
              <Textarea
                rows={2}
                value={difficulties}
                onChange={(e) => setDifficulties(e.target.value)}
                placeholder="Where did you get stuck?"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Open Questions / Next Steps
              </label>
              <Textarea
                rows={2}
                value={questions}
                onChange={(e) => setQuestions(e.target.value)}
                placeholder="What to investigate or drill next?"
              />
            </div>
          </div>
        )}
      </Card>

      {/* Session History */}
      <Card>
        <h2 className="mb-4 text-sm font-semibold">Session History</h2>
        <div className="space-y-2.5">
          {(data?.sessions ?? []).map((s) => (
            <div
              key={s.id}
              className="rounded-md border bg-[var(--bg-canvas)] p-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-medium">
                  {s.chunkTitle ?? s.pathTitle ?? "General Study"}{" "}
                  <span className="font-normal text-[var(--text-secondary)]">
                    · {new Date(s.startedAt).toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-nums font-semibold">
                    {formatDuration(s.elapsedSeconds)}
                  </span>
                  <StatusBadge status={s.status} />
                </div>
              </div>
              {s.conceptsLearned && (
                <p className="mt-1.5 text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Learned:</strong> {s.conceptsLearned}
                </p>
              )}
              {s.difficulties && (
                <p className="mt-1 text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Difficulties:</strong>{" "}
                  {s.difficulties}
                </p>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
