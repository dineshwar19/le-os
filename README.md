# LE OS

> **Learn Consistently. Track Intelligently. Grow Continuously.**

A dark-first, modular-monolith Personal Learning Management System built with **Next.js 15 (App Router + TypeScript)**, **PostgreSQL 16** (local Docker or **Supabase**), **Drizzle ORM**, **Better Auth**, **AI via Anthropic Claude** (Gemini also supported), and **GitHub Git Data API (`@octokit/rest`)**.

## Included Modules (All 11 Modules)

1. **Learning Dashboard (`/dashboard`)** — KPIs, Continue Learning CTA, weekly study chart, streak, upcoming revisions, active goals.
2. **Learning Roadmaps (`/paths`, `/paths/[id]`)** — Content-independent `Goal → Path → Module → Chunk → Activity` hierarchy, reordering, DAG prerequisite cycle detection, deterministic progress rollups.
3. **Study Session Tracker (`/sessions`)** — Server-authoritative timer (`start`, `pause`, `resume`, `stop`), structured reflections, daily/weekly summaries.
4. **Personal Knowledge Base (`/notes`)** — Markdown + code blocks, live preview, tags, bookmarks, PostgreSQL GIN full-text search, revision history snapshots, explicit GitHub opt-in toggle.
5. **AI Learning Assistant (`/ai`)** — Editable roadmap generation, topic breakdown, multi-level explanations, flashcards/quizzes, knowledge gap diagnostics, mentor chat (strictly server-side, never auto-completes chunks).
6. **Revision Center (`/revisions`)** — Spaced repetition (`1, 3, 7, 14, 30` days), flashcards, MCQ & short-answer quizzes, missed-question tracking.
7. **Learning Analytics & Habits (`/analytics`)** — Effectiveness score, 30-day consistency, quiz accuracy, 26-week heatmap, guilt-free rest days.
8. **Resource Library (`/resources`)** — Videos, docs, repos, articles, blogs, PDFs, courses with completion tracking.
9. **Project Tracker (`/projects`)** — Projects, tasks/milestones, GitHub repo links, technical challenges, architectural decisions (ADRs).
10. **GitHub Learning Journal (`/github`)** — Encrypted token storage (AES-256-GCM), OAuth or fine-grained PAT connection, **PUSH TO GITHUB** with interactive Markdown commit preview, README marker preservation, atomic commits, duplicate detection, sync history & retry.
11. **Settings & Portability (`/settings`)** — Dark/light theme toggle, daily/weekly/monthly targets, full JSON workspace backup, `.ics` calendar export.

## Quick Start (Local Development)

### 1. Start PostgreSQL 16
```bash
docker compose up -d
```

### 2. Configure Environment Variables
```bash
cp .env.example .env.local
```
Generate secure secrets for `.env.local`:
```bash
openssl rand -hex 32   # Use for BETTER_AUTH_SECRET
openssl rand -hex 32   # Use for TOKEN_ENCRYPTION_KEY (must be 64 hex chars)
```
Optionally add `ANTHROPIC_API_KEY` (for the AI Assistant; or `AI_PROVIDER=gemini` with `GEMINI_API_KEY`) and `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET` (for OAuth, or connect via a fine-grained GitHub Personal Access Token directly in `/github`).

### 3. Install Dependencies & Push Database Schema
```bash
pnpm install
pnpm db:push
```
*(Or generate & apply SQL migrations via `pnpm db:generate && pnpm db:migrate`.)*

### 4. Run Tests & Start App
```bash
pnpm typecheck
pnpm test
RUN_DB_INTEGRATION_TESTS=1 pnpm test   # Runs PostgreSQL data-isolation tests
pnpm dev
```

Open **http://localhost:3000**, register your personal account, and start building your first roadmap.
