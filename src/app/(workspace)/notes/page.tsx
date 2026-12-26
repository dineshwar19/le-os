"use client";

import React, { useEffect, useState } from "react";
import { Plus, Search, Bookmark, History, Github, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Button, Card, Input, MarkdownPreview, Textarea } from "@/components/ui/primitives";

interface NoteItem {
  id: string;
  chunkId: string | null;
  chunkTitle?: string | null;
  title: string;
  /** Present only on a single-note fetch; the list omits note bodies. */
  contentMarkdown?: string;
  tags: string[];
  isBookmarked: boolean;
  isRevisionNote: boolean;
  publishToGithub: boolean;
  updatedAt: string;
}

interface NoteRevision {
  id: string;
  titleSnapshot: string;
  contentSnapshot: string;
  createdAt: string;
}

export default function NotesPage() {
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"edit" | "preview">("edit");
  const [revisions, setRevisions] = useState<NoteRevision[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [savedNotice, setSavedNotice] = useState("");

  const loadNotes = async (q?: string) => {
    const url = q && q.trim() ? `/api/v1/notes/search?q=${encodeURIComponent(q)}` : "/api/v1/notes";
    const list = await apiFetch<NoteItem[]>(url);
    setNotes(list);
    if (!selectedId && list.length > 0) {
      selectNote(list[0]);
    }
  };

  const selectNote = async (note: NoteItem) => {
    // The list omits bodies, so load the full note when it's opened.
    const full = await apiFetch<NoteItem>(`/api/v1/notes/${note.id}`);
    setSelectedId(full.id);
    setTitle(full.title);
    setContent(full.contentMarkdown ?? "");
    setTagsText((full.tags ?? []).join(", "));
    setShowHistory(false);
  };

  useEffect(() => {
    // Mount-only load; search is driven explicitly by the user, not by this effect.
    loadNotes().catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedNote = notes.find((n) => n.id === selectedId) ?? null;

  const handleCreate = async () => {
    const created = await apiFetch<NoteItem>("/api/v1/notes", {
      method: "POST",
      body: JSON.stringify({
        title: "Untitled Note",
        contentMarkdown: "# Concept Overview\n\n```java\n// Add code example\n```\n",
        tags: [],
      }),
    });
    await loadNotes(search);
    selectNote(created);
  };

  const handleSave = async (extra?: Partial<NoteItem>) => {
    if (!selectedId) return;
    const tags = tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    await apiFetch(`/api/v1/notes/${selectedId}`, {
      method: "PATCH",
      body: JSON.stringify({
        title,
        contentMarkdown: content,
        tags,
        ...extra,
      }),
    });
    setSavedNotice("Saved");
    setTimeout(() => setSavedNotice(""), 1500);
    await loadNotes(search);
  };

  const handleLoadHistory = async () => {
    if (!selectedId) return;
    const list = await apiFetch<NoteRevision[]>(`/api/v1/notes/${selectedId}/revisions`);
    setRevisions(list);
    setShowHistory((v) => !v);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left Rail: Search + Note List */}
      <Card className="space-y-3 lg:col-span-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Knowledge Base</h2>
          <Button size="sm" onClick={handleCreate}>
            <Plus className="h-3.5 w-3.5" />
            New Note
          </Button>
        </div>

        <div className="flex gap-1.5">
          <Input
            placeholder="Full-text search notes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadNotes(search)}
          />
          <Button size="sm" variant="secondary" onClick={() => loadNotes(search)}>
            <Search className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="max-h-[65vh] space-y-1.5 overflow-y-auto">
          {notes.map((n) => (
            <button
              key={n.id}
              onClick={() => void selectNote(n)}
              className={`w-full rounded-md border p-2.5 text-left transition-colors cursor-pointer ${
                n.id === selectedId
                  ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)]"
                  : "border-transparent bg-[var(--bg-canvas)] hover:border-[var(--border-subtle)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold">{n.title}</span>
                <div className="flex gap-1">
                  {n.isBookmarked && <Bookmark className="h-3 w-3 text-amber-400" />}
                  {n.publishToGithub && <Github className="h-3 w-3 text-emerald-400" />}
                </div>
              </div>
              <div className="mt-1 truncate text-[11px] text-[var(--text-secondary)]">
                {n.tags.length > 0 ? n.tags.map((t) => `#${t}`).join(" ") : "No tags"}
              </div>
            </button>
          ))}
        </div>
      </Card>

      {/* Right Pane: Editor & Live Preview */}
      <Card className="space-y-4 lg:col-span-8">
        {selectedNote ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant={viewMode === "edit" ? "primary" : "secondary"}
                  onClick={() => setViewMode("edit")}
                >
                  Edit Markdown
                </Button>
                <Button
                  size="sm"
                  variant={viewMode === "preview" ? "primary" : "secondary"}
                  onClick={() => setViewMode("preview")}
                >
                  Preview
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  variant={selectedNote.isBookmarked ? "primary" : "secondary"}
                  onClick={() => handleSave({ isBookmarked: !selectedNote.isBookmarked })}
                >
                  <Bookmark className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant={selectedNote.publishToGithub ? "primary" : "secondary"}
                  onClick={() => handleSave({ publishToGithub: !selectedNote.publishToGithub })}
                  title="Only notes explicitly enabled here are published to GitHub"
                >
                  <Github className="h-3.5 w-3.5" />
                  {selectedNote.publishToGithub ? "GitHub: Public" : "GitHub: Private"}
                </Button>
                <Button size="sm" variant="secondary" onClick={handleLoadHistory}>
                  <History className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" onClick={() => handleSave()}>
                  Save {savedNotice && `(${savedNotice})`}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={async () => {
                    await apiFetch(`/api/v1/notes/${selectedNote.id}`, { method: "DELETE" });
                    setSelectedId(null);
                    await loadNotes(search);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Note title"
                className="sm:col-span-2 font-semibold"
              />
              <Input
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="tags (comma separated)"
              />
            </div>

            {showHistory && (
              <div className="rounded-md border bg-[var(--bg-canvas)] p-3 text-xs space-y-2">
                <div className="font-semibold">Note Revision History</div>
                {revisions.map((rev) => (
                  <div key={rev.id} className="flex items-center justify-between border-t pt-1.5">
                    <span>
                      {rev.titleSnapshot} · {new Date(rev.createdAt).toLocaleString()}
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setTitle(rev.titleSnapshot);
                        setContent(rev.contentSnapshot);
                        setShowHistory(false);
                      }}
                    >
                      Restore Snapshot
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {viewMode === "edit" ? (
              <Textarea
                rows={18}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="font-mono-nums text-xs leading-relaxed"
                placeholder="Write Markdown with fenced code blocks..."
              />
            ) : (
              <div className="min-h-[360px] rounded-md border bg-[var(--bg-canvas)] p-4">
                <MarkdownPreview content={content} />
              </div>
            )}
          </>
        ) : (
          <div className="py-12 text-center text-sm text-[var(--text-secondary)]">
            Create or select a note to start writing.
          </div>
        )}
      </Card>
    </div>
  );
}
