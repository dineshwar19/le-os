"use client";

import React, { useEffect, useState } from "react";
import { Github, UploadCloud, RefreshCw, ExternalLink, Unplug } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { clientTimeZone, toDateKey } from "@/lib/utils";
import { Button, Card, Input, StatusBadge, Textarea } from "@/components/ui/primitives";

interface RepoConfig {
  id: string;
  owner: string;
  name: string;
  fullName: string;
  branch: string;
  isPrivate: boolean;
  isDefault: boolean;
}

interface RemoteRepo {
  owner: string;
  name: string;
  fullName: string;
  defaultBranch: string;
  isPrivate: boolean;
}

interface SyncPreview {
  repository: RepoConfig;
  dateKey: string;
  files: Array<{ path: string; content: string }>;
  suggestedCommitMessage: string;
  isDuplicateOfLastSync: boolean;
}

interface SyncHistoryItem {
  id: string;
  syncDate: string;
  status: string;
  commitMessage: string;
  commitUrl: string | null;
  fileCount: number;
  errorMessage: string | null;
  createdAt: string;
}

export default function GitHubSyncPage() {
  const [connection, setConnection] = useState<{
    githubUsername: string;
    avatarUrl: string | null;
  } | null>(null);
  const [configuredRepos, setConfiguredRepos] = useState<RepoConfig[]>([]);
  const [remoteRepos, setRemoteRepos] = useState<RemoteRepo[]>([]);
  const [history, setHistory] = useState<SyncHistoryItem[]>([]);

  const [patInput, setPatInput] = useState("");
  const [selectedRepoId, setSelectedRepoId] = useState("");
  const [dateKey, setDateKey] = useState(toDateKey(new Date(), clientTimeZone()));
  const [preview, setPreview] = useState<SyncPreview | null>(null);
  const [activeFileIdx, setActiveFileIdx] = useState(0);
  const [commitMessage, setCommitMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successCommitUrl, setSuccessCommitUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = async () => {
    const [status, hist] = await Promise.all([
      apiFetch<{ connection: typeof connection; repositories: RepoConfig[] }>(
        "/api/v1/github/connection"
      ),
      apiFetch<SyncHistoryItem[]>("/api/v1/github/sync/history"),
    ]);
    setConnection(status.connection);
    setConfiguredRepos(status.repositories);
    setHistory(hist);
    if (!selectedRepoId && status.repositories.length > 0) {
      setSelectedRepoId(status.repositories[0].id);
    }
  };

  useEffect(() => {
    // Mount-only load; `reload` is recreated each render and must not re-trigger this effect.
    reload().catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleConnectPat = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiFetch("/api/v1/github/connection", {
        method: "POST",
        body: JSON.stringify({ personalAccessToken: patInput }),
      });
      setPatInput("");
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to connect GitHub");
    } finally {
      setBusy(false);
    }
  };

  const handleFetchRemoteRepos = async () => {
    setError(null);
    setBusy(true);
    try {
      setRemoteRepos(await apiFetch<RemoteRepo[]>("/api/v1/github/repositories"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch repositories");
    } finally {
      setBusy(false);
    }
  };

  const handlePreviewPush = async () => {
    if (!selectedRepoId) {
      setError("Select a target repository first.");
      return;
    }
    setError(null);
    setSuccessCommitUrl(null);
    setBusy(true);
    try {
      const data = await apiFetch<SyncPreview>("/api/v1/github/sync/preview", {
        method: "POST",
        body: JSON.stringify({ repositoryId: selectedRepoId, dateKey }),
      });
      setPreview(data);
      setCommitMessage(data.suggestedCommitMessage);
      setActiveFileIdx(0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to build preview");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPush = async () => {
    if (!preview) return;
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ commitUrl: string }>("/api/v1/github/sync/push", {
        method: "POST",
        body: JSON.stringify({
          repositoryId: preview.repository.id,
          dateKey: preview.dateKey,
          commitMessage,
          files: preview.files,
          allowDuplicate: preview.isDuplicateOfLastSync,
        }),
      });
      setSuccessCommitUrl(res.commitUrl);
      setPreview(null);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Push failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <Card className="border-red-500/40 bg-red-500/10 text-xs text-red-300">{error}</Card>
      )}
      {successCommitUrl && (
        <Card className="flex items-center justify-between border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-300">
          <span>Verified commit pushed to GitHub!</span>
          <a
            href={successCommitUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 underline"
          >
            View Commit <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </Card>
      )}

      {/* Connection Bar */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Github className="h-5 w-5" />
            <div>
              <div className="text-sm font-semibold">
                {connection ? `Connected as @${connection.githubUsername}` : "Connect GitHub"}
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Tokens are encrypted server-side with AES-256-GCM. Private notes stay excluded by
                default.
              </div>
            </div>
          </div>

          {connection && (
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={handleFetchRemoteRepos} disabled={busy}>
                Load Repositories
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={async () => {
                  await apiFetch("/api/v1/github/connection", { method: "DELETE" });
                  setPreview(null);
                  await reload();
                }}
              >
                <Unplug className="h-3.5 w-3.5" />
                Disconnect
              </Button>
            </div>
          )}
        </div>

        {!connection && (
          <div className="grid gap-4 border-t pt-4 md:grid-cols-2">
            <form onSubmit={handleConnectPat} className="space-y-2">
              <div className="text-xs font-medium">
                Option 1: Fine-Grained Personal Access Token (Fastest Solo Setup)
              </div>
              <Input
                type="password"
                placeholder="github_pat_... (Contents: Read & Write on your learning repo)"
                value={patInput}
                onChange={(e) => setPatInput(e.target.value)}
                required
              />
              <Button type="submit" size="sm" disabled={busy}>
                Encrypt & Connect Token
              </Button>
            </form>
            <div className="space-y-2">
              <div className="text-xs font-medium">Option 2: GitHub OAuth App</div>
              <p className="text-xs text-[var(--text-secondary)]">
                Configure <code>GITHUB_CLIENT_ID</code> and <code>GITHUB_CLIENT_SECRET</code> in{" "}
                <code>.env.local</code>.
              </p>
              <a href="/api/v1/github/oauth/start">
                <Button size="sm" variant="secondary" type="button">
                  Connect via GitHub OAuth
                </Button>
              </a>
            </div>
          </div>
        )}

        {/* Remote repo selector */}
        {remoteRepos.length > 0 && (
          <div className="space-y-2 border-t pt-4">
            <div className="text-xs font-semibold">Select Repository to Link</div>
            <div className="grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2">
              {remoteRepos.map((r) => (
                <div
                  key={r.fullName}
                  className="flex items-center justify-between rounded border bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                >
                  <span className="truncate">
                    {r.fullName} ({r.defaultBranch})
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      const saved = await apiFetch<RepoConfig>("/api/v1/github/repositories", {
                        method: "POST",
                        body: JSON.stringify({
                          owner: r.owner,
                          name: r.name,
                          branch: r.defaultBranch,
                          isPrivate: r.isPrivate,
                        }),
                      });
                      setSelectedRepoId(saved.id);
                      setRemoteRepos([]);
                      await reload();
                    }}
                  >
                    Use Repo
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* One-Click PUSH TO GITHUB Panel */}
      {connection && (
        <Card className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap gap-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                Target Repository
              </label>
              <select
                value={selectedRepoId}
                onChange={(e) => setSelectedRepoId(e.target.value)}
                className="rounded-md border bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              >
                <option value="">Select linked repository...</option>
                {configuredRepos.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.fullName} ({r.branch})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Journal Date</label>
              <Input
                type="date"
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                className="w-44"
              />
            </div>
          </div>

          <Button onClick={handlePreviewPush} disabled={busy || !selectedRepoId}>
            <UploadCloud className="h-4 w-4" />
            PUSH TO GITHUB
          </Button>
        </Card>
      )}

      {/* Interactive Commit Preview & Markdown Editor */}
      {preview && (
        <Card className="space-y-4 border-[var(--accent-primary)]/50">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
            <div>
              <h2 className="text-sm font-semibold">
                Commit Preview → {preview.repository.fullName} ({preview.repository.branch})
              </h2>
              {preview.isDuplicateOfLastSync && (
                <p className="text-xs text-amber-400">
                  Duplicate check: content matches your previous commit. Edit Markdown below if
                  needed.
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setPreview(null)}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleConfirmPush} disabled={busy}>
                Confirm & Push ({preview.files.length} files)
              </Button>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="space-y-1.5 lg:col-span-4">
              {preview.files.map((f, idx) => (
                <button
                  key={f.path}
                  onClick={() => setActiveFileIdx(idx)}
                  className={`w-full rounded border px-2.5 py-2 text-left font-mono-nums text-xs cursor-pointer ${
                    idx === activeFileIdx
                      ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)]"
                      : "bg-[var(--bg-canvas)]"
                  }`}
                >
                  {f.path}
                </button>
              ))}
            </div>
            <div className="space-y-3 lg:col-span-8">
              <Input
                value={commitMessage}
                onChange={(e) => setCommitMessage(e.target.value)}
                placeholder="Commit message"
              />
              {preview.files[activeFileIdx] && (
                <Textarea
                  rows={16}
                  className="font-mono-nums text-xs"
                  value={preview.files[activeFileIdx].content}
                  onChange={(e) => {
                    const updated = [...preview.files];
                    updated[activeFileIdx] = { ...updated[activeFileIdx], content: e.target.value };
                    setPreview({ ...preview, files: updated });
                  }}
                />
              )}
            </div>
          </div>
        </Card>
      )}

      {/* Sync History */}
      <Card>
        <h2 className="mb-3 text-sm font-semibold">Synchronization History</h2>
        <div className="space-y-2">
          {history.map((h) => (
            <div
              key={h.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded border bg-[var(--bg-canvas)] p-3 text-xs"
            >
              <div>
                <div className="font-medium">{h.commitMessage}</div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {h.syncDate} · {h.fileCount} files · {new Date(h.createdAt).toLocaleString()}
                </div>
                {h.errorMessage && <div className="mt-1 text-red-400">{h.errorMessage}</div>}
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={h.status} />
                {h.commitUrl && (
                  <a
                    href={h.commitUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[var(--accent-primary)] hover:underline"
                  >
                    Commit ↗
                  </a>
                )}
                {h.status === "FAILED" && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      await apiFetch(`/api/v1/github/sync/${h.id}/retry`, { method: "POST" });
                      await reload();
                    }}
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </Button>
                )}
              </div>
            </div>
          ))}
          {history.length === 0 && (
            <p className="text-xs text-[var(--text-secondary)]">No GitHub pushes yet.</p>
          )}
        </div>
      </Card>
    </div>
  );
}
