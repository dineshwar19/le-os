"use client";

import React, { useEffect, useState } from "react";
import { Plus, ExternalLink, Trash2, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Button, Card, Input } from "@/components/ui/primitives";

interface ResourceItem {
  id: string;
  title: string;
  url: string;
  type: string;
  notes: string | null;
  isCompleted: boolean;
}

const RESOURCE_TYPES = ["YOUTUBE", "DOCS", "GITHUB_REPO", "ARTICLE", "BLOG", "PDF", "COURSE", "OTHER"];

export default function ResourcesPage() {
  const [items, setItems] = useState<ResourceItem[]>([]);
  const [filterType, setFilterType] = useState("ALL");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [type, setType] = useState("DOCS");
  const [notes, setNotes] = useState("");

  const reload = async () => {
    setItems(await apiFetch<ResourceItem[]>("/api/v1/resources"));
  };

  useEffect(() => {
    reload().catch(console.error);
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/v1/resources", {
      method: "POST",
      body: JSON.stringify({ title, url, type, notes }),
    });
    setTitle("");
    setUrl("");
    setNotes("");
    await reload();
  };

  const filtered = filterType === "ALL" ? items : items.filter((i) => i.type === filterType);

  return (
    <div className="space-y-6">
      <Card>
        <h2 className="mb-3 text-sm font-semibold">Save Learning Resource</h2>
        <form onSubmit={handleAdd} className="grid gap-3 sm:grid-cols-4">
          <Input
            placeholder="Title (e.g., Designing Data-Intensive Apps)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <Input
            type="url"
            placeholder="https://..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="rounded-md border bg-[var(--bg-canvas)] px-3 py-2 text-sm"
          >
            {RESOURCE_TYPES.map((t) => (
              <option key={t} value={t}>
                {t.replace("_", " ")}
              </option>
            ))}
          </select>
          <Button type="submit">
            <Plus className="h-4 w-4" />
            Save Resource
          </Button>
        </form>
      </Card>

      <div className="flex flex-wrap gap-1.5">
        {["ALL", ...RESOURCE_TYPES].map((t) => (
          <Button
            key={t}
            size="sm"
            variant={filterType === t ? "primary" : "secondary"}
            onClick={() => setFilterType(t)}
          >
            {t.replace("_", " ")}
          </Button>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {filtered.map((r) => (
          <Card key={r.id} className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                {r.type}
              </span>
              <a
                href={r.url}
                target="_blank"
                rel="noreferrer"
                className="mt-1.5 flex items-center gap-1.5 text-sm font-medium hover:text-[var(--accent-primary)]"
              >
                <span className="truncate">{r.title}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
              <div className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">{r.url}</div>
            </div>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant={r.isCompleted ? "primary" : "ghost"}
                onClick={async () => {
                  await apiFetch(`/api/v1/resources/${r.id}`, {
                    method: "PATCH",
                    body: JSON.stringify({ isCompleted: !r.isCompleted }),
                  });
                  await reload();
                }}
              >
                <CheckCircle2 className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await apiFetch(`/api/v1/resources/${r.id}`, { method: "DELETE" });
                  await reload();
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
