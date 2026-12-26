"use client";

import React, { useEffect, useState } from "react";
import { RotateCcw, Plus, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Button, Card, Input, Textarea } from "@/components/ui/primitives";

interface Flashcard {
  id: string;
  front: string;
  back: string;
  intervalDays: number;
  chunkTitle: string | null;
}

interface QuizQuestion {
  id: string;
  type: "MCQ" | "SHORT_ANSWER";
  prompt: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
}

interface QuizItem {
  id: string;
  title: string;
  questions: QuizQuestion[];
}

interface RevisionBundle {
  dueFlashcards: Flashcard[];
  allFlashcardsCount: number;
  topicSchedules: Array<{
    id: string;
    chunkTitle: string;
    intervalDays: number;
    isDue: boolean;
    nextReviewAt: string;
    lastScorePercent: number | null;
  }>;
  quizzes: QuizItem[];
  recentAttempts: Array<{
    id: string;
    scorePercent: number;
    correctCount: number;
    totalQuestions: number;
    completedAt: string;
  }>;
}

export default function RevisionsPage() {
  const [data, setData] = useState<RevisionBundle | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [activeQuiz, setActiveQuiz] = useState<QuizItem | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [quizResult, setQuizResult] = useState<{
    scorePercent: number;
    correctCount: number;
    totalQuestions: number;
    missedQuestionIds: string[];
  } | null>(null);

  const reload = async () => {
    setData(await apiFetch<RevisionBundle>("/api/v1/revisions/due"));
  };

  useEffect(() => {
    reload().catch(console.error);
  }, []);

  const currentCard = data?.dueFlashcards[0] ?? null;

  const handleRate = async (rating: "AGAIN" | "HARD" | "GOOD" | "EASY") => {
    if (!currentCard) return;
    await apiFetch(`/api/v1/flashcards/${currentCard.id}/review`, {
      method: "POST",
      body: JSON.stringify({ rating }),
    });
    setRevealed(false);
    await reload();
  };

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!front.trim() || !back.trim()) return;
    await apiFetch("/api/v1/flashcards", {
      method: "POST",
      body: JSON.stringify({ items: [{ front, back }] }),
    });
    setFront("");
    setBack("");
    await reload();
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz) return;
    const res = await apiFetch<{
      attempt: {
        scorePercent: number;
        correctCount: number;
        totalQuestions: number;
        missedQuestionIds: string[];
      };
    }>(`/api/v1/quizzes/${activeQuiz.id}/attempts`, {
      method: "POST",
      body: JSON.stringify({ answers }),
    });
    setQuizResult(res.attempt);
    await reload();
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Flashcard Spaced Repetition Deck */}
        <Card className="space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <RotateCcw className="h-4 w-4 text-amber-400" />
              Spaced Repetition Queue (1d → 3d → 7d → 14d → 30d)
            </h2>
            <span className="font-mono-nums text-xs text-[var(--text-secondary)]">
              {data?.dueFlashcards.length ?? 0} due / {data?.allFlashcardsCount ?? 0} total
            </span>
          </div>

          {currentCard ? (
            <div className="space-y-4 rounded-lg border bg-[var(--bg-canvas)] p-6">
              <div className="text-[11px] text-[var(--text-secondary)]">
                {currentCard.chunkTitle ?? "General Deck"} · Current interval:{" "}
                {currentCard.intervalDays}d
              </div>
              <div className="text-base font-medium">{currentCard.front}</div>
              {revealed ? (
                <>
                  <div className="border-t pt-4 text-sm text-[var(--text-secondary)]">
                    {currentCard.back}
                  </div>
                  <div className="grid grid-cols-4 gap-2 pt-2">
                    <Button size="sm" variant="danger" onClick={() => handleRate("AGAIN")}>
                      Again (1d)
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => handleRate("HARD")}>
                      Hard
                    </Button>
                    <Button size="sm" variant="primary" onClick={() => handleRate("GOOD")}>
                      Good
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => handleRate("EASY")}>
                      Easy
                    </Button>
                  </div>
                </>
              ) : (
                <Button variant="secondary" onClick={() => setRevealed(true)}>
                  Reveal Answer
                </Button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-md border bg-[var(--bg-canvas)] p-6 text-sm text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              All due flashcards reviewed!
            </div>
          )}

          {/* Quick Add Flashcard */}
          <form onSubmit={handleAddCard} className="space-y-2 border-t pt-4">
            <div className="text-xs font-medium text-[var(--text-secondary)]">Add Flashcard</div>
            <Input
              placeholder="Front (Question / Concept)"
              value={front}
              onChange={(e) => setFront(e.target.value)}
            />
            <Textarea
              rows={2}
              placeholder="Back (Concise explanation)"
              value={back}
              onChange={(e) => setBack(e.target.value)}
            />
            <Button type="submit" size="sm" variant="secondary">
              <Plus className="h-3.5 w-3.5" />
              Add Flashcard
            </Button>
          </form>
        </Card>

        {/* Topic Revision Schedules */}
        <Card className="space-y-3 lg:col-span-5">
          <h2 className="text-sm font-semibold">Topic Revision Schedule</h2>
          {(data?.topicSchedules ?? []).length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Completed learning chunks automatically enter your 1/3/7/14/30-day revision schedule.
            </p>
          ) : (
            <div className="space-y-2">
              {data!.topicSchedules.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded border bg-[var(--bg-canvas)] p-2.5 text-xs"
                >
                  <div>
                    <div className="font-medium">{s.chunkTitle}</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      Interval: {s.intervalDays}d · Next:{" "}
                      {new Date(s.nextReviewAt).toLocaleDateString()}
                    </div>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                      s.isDue ? "bg-amber-500/20 text-amber-300" : "bg-emerald-500/15 text-emerald-400"
                    }`}
                  >
                    {s.isDue ? "Due Now" : "Scheduled"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Quizzes Section */}
      <Card className="space-y-4">
        <h2 className="text-sm font-semibold">Topic Assessments & Quizzes</h2>
        {!activeQuiz ? (
          <div className="grid gap-3 md:grid-cols-3">
            {(data?.quizzes ?? []).map((q) => (
              <div key={q.id} className="rounded border bg-[var(--bg-canvas)] p-3">
                <div className="text-sm font-medium">{q.title}</div>
                <div className="mt-1 text-xs text-[var(--text-secondary)]">
                  {q.questions.length} questions
                </div>
                <Button
                  size="sm"
                  className="mt-3"
                  onClick={() => {
                    setActiveQuiz(q);
                    setAnswers({});
                    setQuizResult(null);
                  }}
                >
                  Start Assessment
                </Button>
              </div>
            ))}
            {(data?.quizzes ?? []).length === 0 && (
              <p className="text-xs text-[var(--text-secondary)]">
                Generate topic quizzes from the AI Assistant tab to assess retention and track missed
                questions.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{activeQuiz.title}</h3>
              <Button size="sm" variant="ghost" onClick={() => setActiveQuiz(null)}>
                Close Quiz
              </Button>
            </div>
            {activeQuiz.questions.map((q, idx) => {
              const missed = quizResult?.missedQuestionIds.includes(q.id);
              return (
                <div
                  key={q.id}
                  className={`space-y-2 rounded border p-3 text-xs ${
                    quizResult
                      ? missed
                        ? "border-red-500/40 bg-red-500/5"
                        : "border-emerald-500/40 bg-emerald-500/5"
                      : "bg-[var(--bg-canvas)]"
                  }`}
                >
                  <div className="font-medium">
                    {idx + 1}. {q.prompt}
                  </div>
                  {q.type === "MCQ" && q.options ? (
                    <div className="space-y-1">
                      {q.options.map((opt) => (
                        <label key={opt} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={q.id}
                            checked={answers[q.id] === opt}
                            onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <Input
                      value={answers[q.id] ?? ""}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      placeholder="Type your concise answer..."
                    />
                  )}
                  {quizResult && (
                    <div className="pt-1 text-[11px] text-[var(--text-secondary)]">
                      <strong>Answer:</strong> {q.correctAnswer} — {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}
            {!quizResult ? (
              <Button onClick={handleSubmitQuiz}>Submit Assessment</Button>
            ) : (
              <div className="text-sm font-semibold text-emerald-400">
                Score: {quizResult.scorePercent}% ({quizResult.correctCount}/{quizResult.totalQuestions})
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
