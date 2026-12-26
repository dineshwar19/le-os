"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Send, Save, BrainCircuit } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Button, Card, Input, MarkdownPreview, Textarea } from "@/components/ui/primitives";

type AiTab = "roadmap" | "explain" | "assess" | "chat" | "gaps";

export default function AiAssistantPage() {
  const router = useRouter();
  const [tab, setTab] = useState<AiTab>("roadmap");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Roadmap Generator state
  const [rmTopic, setRmTopic] = useState("System Design & Distributed Systems");
  const [rmLevel, setRmLevel] = useState("Intermediate");
  const [rmGoal, setRmGoal] = useState("Design production-grade high-scale backend architectures");
  const [rmHours, setRmHours] = useState(10);
  const [rmDraftJson, setRmDraftJson] = useState<string>("");

  // Explainer state
  const [expTopic, setExpTopic] = useState("");
  const [expLevel, setExpLevel] = useState<"BEGINNER" | "INTERMEDIATE" | "ADVANCED">("INTERMEDIATE");
  const [expResult, setExpResult] = useState("");

  // Assessment state
  const [assessTopic, setAssessTopic] = useState("");
  const [assessDraft, setAssessDraft] = useState<{
    title: string;
    flashcards: Array<{ front: string; back: string }>;
    questions: Array<{
      id: string;
      type: "MCQ" | "SHORT_ANSWER";
      prompt: string;
      options?: string[];
      correctAnswer: string;
      explanation: string;
    }>;
  } | null>(null);

  // Chat state
  const [chatInput, setChatInput] = useState("");
  const [deepThinking, setDeepThinking] = useState(false);
  const [messages, setMessages] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);

  // Gap analysis state
  const [gapMarkdown, setGapMarkdown] = useState("");

  const runAction = async (fn: () => Promise<void>) => {
    setError(null);
    setLoading(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "AI request failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold">
            <Sparkles className="h-5 w-5 text-[var(--accent-primary)]" />
            Gemini AI Learning Assistant
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            All AI outputs are editable drafts. AI never marks topics complete without your confirmation.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["roadmap", "Roadmap Generator"],
              ["explain", "Explain Concept"],
              ["assess", "Quizzes & Flashcards"],
              ["gaps", "Knowledge Gaps"],
              ["chat", "AI Mentor Chat"],
            ] as const
          ).map(([id, label]) => (
            <Button
              key={id}
              size="sm"
              variant={tab === id ? "primary" : "secondary"}
              onClick={() => setTab(id)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {error && (
        <Card className="border-red-500/40 bg-red-500/10 text-xs text-red-300">{error}</Card>
      )}

      {/* TAB 1: Roadmap Generator */}
      {tab === "roadmap" && (
        <Card className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              value={rmTopic}
              onChange={(e) => setRmTopic(e.target.value)}
              placeholder="Subject / Topic"
            />
            <Input
              value={rmLevel}
              onChange={(e) => setRmLevel(e.target.value)}
              placeholder="Current level"
            />
            <Input
              value={rmGoal}
              onChange={(e) => setRmGoal(e.target.value)}
              placeholder="Target outcome"
            />
            <Input
              type="number"
              min={1}
              max={60}
              value={rmHours}
              onChange={(e) => setRmHours(Number(e.target.value))}
              placeholder="Weekly hours"
            />
          </div>
          <Button
            disabled={loading}
            onClick={() =>
              runAction(async () => {
                const res = await apiFetch<{ draft: unknown }>("/api/v1/ai/roadmaps/generate", {
                  method: "POST",
                  body: JSON.stringify({
                    topic: rmTopic,
                    currentLevel: rmLevel,
                    goal: rmGoal,
                    weeklyHours: rmHours,
                  }),
                });
                setRmDraftJson(JSON.stringify(res.draft, null, 2));
              })
            }
          >
            <Sparkles className="h-4 w-4" />
            {loading ? "Generating draft roadmap..." : "Generate Editable Roadmap Draft"}
          </Button>

          {rmDraftJson && (
            <div className="space-y-3 border-t pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--accent-primary)]">
                  Editable Roadmap Draft (JSON) — Review & Customize Before Saving
                </span>
                <Button
                  size="sm"
                  onClick={() =>
                    runAction(async () => {
                      const parsed = JSON.parse(rmDraftJson);
                      const created = await apiFetch<{ id: string }>("/api/v1/paths/import-draft", {
                        method: "POST",
                        body: JSON.stringify(parsed),
                      });
                      router.push(`/paths/${created.id}`);
                    })
                  }
                >
                  <Save className="h-3.5 w-3.5" />
                  Save to My Learning Paths
                </Button>
              </div>
              <Textarea
                rows={16}
                value={rmDraftJson}
                onChange={(e) => setRmDraftJson(e.target.value)}
                className="font-mono-nums text-xs"
              />
            </div>
          )}
        </Card>
      )}

      {/* TAB 2: Multi-Level Explainer */}
      {tab === "explain" && (
        <Card className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Input
              className="flex-1"
              value={expTopic}
              onChange={(e) => setExpTopic(e.target.value)}
              placeholder="Topic to explain (e.g., Consistent Hashing, Java G1GC, Raft Consensus)"
            />
            <select
              value={expLevel}
              onChange={(e) => setExpLevel(e.target.value as typeof expLevel)}
              className="rounded-md border bg-[var(--bg-canvas)] px-3 py-2 text-sm"
            >
              <option value="BEGINNER">Beginner</option>
              <option value="INTERMEDIATE">Intermediate</option>
              <option value="ADVANCED">Advanced</option>
            </select>
            <Button
              disabled={loading || !expTopic.trim()}
              onClick={() =>
                runAction(async () => {
                  const res = await apiFetch<{ markdown: string }>("/api/v1/ai/explain", {
                    method: "POST",
                    body: JSON.stringify({ topic: expTopic, level: expLevel }),
                  });
                  setExpResult(res.markdown);
                })
              }
            >
              {loading ? "Thinking..." : "Explain"}
            </Button>
          </div>
          {expResult && (
            <div className="space-y-3 border-t pt-4">
              <div className="flex justify-end">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    runAction(async () => {
                      await apiFetch("/api/v1/notes", {
                        method: "POST",
                        body: JSON.stringify({
                          title: `${expTopic} (${expLevel})`,
                          contentMarkdown: expResult,
                          tags: ["ai-explanation", expLevel.toLowerCase()],
                          isRevisionNote: true,
                        }),
                      });
                      router.push("/notes");
                    })
                  }
                >
                  <Save className="h-3.5 w-3.5" />
                  Save to My Notes
                </Button>
              </div>
              <MarkdownPreview content={expResult} />
            </div>
          )}
        </Card>
      )}

      {/* TAB 3: Assessment Generator */}
      {tab === "assess" && (
        <Card className="space-y-4">
          <div className="flex gap-2">
            <Input
              value={assessTopic}
              onChange={(e) => setAssessTopic(e.target.value)}
              placeholder="Topic for flashcards & quiz (e.g., Cache Invalidation Strategies)"
            />
            <Button
              disabled={loading || !assessTopic.trim()}
              onClick={() =>
                runAction(async () => {
                  const res = await apiFetch<{ draft: NonNullable<typeof assessDraft> }>(
                    "/api/v1/ai/assessments/generate",
                    {
                      method: "POST",
                      body: JSON.stringify({ topic: assessTopic, questionCount: 5 }),
                    }
                  );
                  setAssessDraft(res.draft);
                })
              }
            >
              {loading ? "Generating..." : "Generate Draft"}
            </Button>
          </div>

          {assessDraft && (
            <div className="space-y-4 border-t pt-4">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold">
                  {assessDraft.title} ({assessDraft.flashcards.length} flashcards,{" "}
                  {assessDraft.questions.length} quiz questions)
                </div>
                <Button
                  size="sm"
                  onClick={() =>
                    runAction(async () => {
                      await Promise.all([
                        apiFetch("/api/v1/flashcards", {
                          method: "POST",
                          body: JSON.stringify({ items: assessDraft.flashcards }),
                        }),
                        apiFetch("/api/v1/quizzes", {
                          method: "POST",
                          body: JSON.stringify({
                            title: assessDraft.title,
                            questions: assessDraft.questions,
                          }),
                        }),
                      ]);
                      router.push("/revisions");
                    })
                  }
                >
                  <Save className="h-3.5 w-3.5" />
                  Save to Revision Center
                </Button>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {assessDraft.flashcards.map((fc, i) => (
                  <div key={i} className="rounded border bg-[var(--bg-canvas)] p-3 text-xs">
                    <div className="font-semibold">Q: {fc.front}</div>
                    <div className="mt-1 text-[var(--text-secondary)]">A: {fc.back}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* TAB 4: Knowledge Gap Detection */}
      {tab === "gaps" && (
        <Card className="space-y-4">
          <p className="text-xs text-[var(--text-secondary)]">
            Analyzes your completed topics, study session difficulties, and weekly consistency to
            surface knowledge gaps and personalized recommendations.
          </p>
          <Button
            disabled={loading}
            onClick={() =>
              runAction(async () => {
                const res = await apiFetch<{ analysisMarkdown: string }>("/api/v1/ai/insights/analyze", {
                  method: "POST",
                });
                setGapMarkdown(res.analysisMarkdown);
              })
            }
          >
            <BrainCircuit className="h-4 w-4" />
            {loading ? "Analyzing learning signals..." : "Run Knowledge Gap Analysis"}
          </Button>
          {gapMarkdown && (
            <div className="border-t pt-4">
              <MarkdownPreview content={gapMarkdown} />
            </div>
          )}
        </Card>
      )}

      {/* TAB 5: Assistant Chat */}
      {tab === "chat" && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between border-b pb-2">
            <span className="text-xs text-[var(--text-secondary)]">
              First-principles engineering mentor chat
            </span>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={deepThinking}
                onChange={(e) => setDeepThinking(e.target.checked)}
              />
              Use Pro Model (Deep Reasoning)
            </label>
          </div>
          <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {messages.length === 0 && (
              <p className="py-8 text-center text-xs text-[var(--text-secondary)]">
                Ask about architecture trade-offs, algorithms, debugging mental models, or study strategy.
              </p>
            )}
            {messages.map((m, i) => (
              <div
                key={i}
                className={`rounded-md border p-3 text-xs ${
                  m.role === "user"
                    ? "ml-10 border-[var(--accent-primary)]/40 bg-[var(--bg-elevated)]"
                    : "mr-10 bg-[var(--bg-canvas)]"
                }`}
              >
                <div className="mb-1 text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                  {m.role === "user" ? "You" : "Gemini Mentor"}
                </div>
                <MarkdownPreview content={m.content} />
              </div>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!chatInput.trim() || loading) return;
              const nextMessages = [...messages, { role: "user" as const, content: chatInput }];
              setMessages(nextMessages);
              setChatInput("");
              runAction(async () => {
                const res = await apiFetch<{ reply: string }>("/api/v1/ai/chat", {
                  method: "POST",
                  body: JSON.stringify({ messages: nextMessages, deepThinking }),
                });
                setMessages([...nextMessages, { role: "assistant", content: res.reply }]);
              });
            }}
          >
            <Input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask your learning assistant..."
            />
            <Button type="submit" disabled={loading}>
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
