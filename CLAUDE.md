# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Single-user Personal Learning Management System: Next.js 15 (App Router, TypeScript, React 19, Tailwind v4), PostgreSQL 16 via Drizzle ORM (local Docker or Supabase), Better Auth (email/password), an AI provider layer (Anthropic Claude by default, Google Gemini supported), and GitHub (`@octokit/rest`). Package manager is **pnpm**.

## Commands

```bash
docker compose up -d                 # PostgreSQL 16 on localhost:5432
cp .env.example .env.local           # then fill BETTER_AUTH_SECRET, TOKEN_ENCRYPTION_KEY (64 hex chars); optional ANTHROPIC_API_KEY, GITHUB_CLIENT_ID/SECRET
pnpm install
pnpm db:push                         # quick schema sync for local dev
pnpm db:generate                     # after editing src/server/db/schema (writes src/server/db/migrations)
pnpm db:migrate                      # apply committed migrations (uses DATABASE_MIGRATION_URL if set; CI and production)
pnpm dev                             # Turbopack dev server on :3000
pnpm typecheck                       # tsc --noEmit
pnpm lint                            # ESLint (next/core-web-vitals + next/typescript)
pnpm test                            # vitest run (unit tests; DB tests skipped)
RUN_DB_INTEGRATION_TESTS=1 pnpm test # also runs DB-backed tests (needs Postgres up + migrations applied)
pnpm vitest run tests/progress.test.ts          # single file
pnpm vitest run -t "spaced repetition"          # by test name
pnpm build                           # production build; validates route exports
pnpm db:studio
```

Tests live in `tests/**/*.test.ts` (not colocated). `vitest.config.ts` aliases `@` → `src` and stubs `server-only` with `tests/mocks/server-only.ts`, so server modules can be imported in tests. DB integration tests use `describe.skipIf(!process.env.RUN_DB_INTEGRATION_TESTS)`. CI (`.github/workflows/ci.yml`) runs typecheck, lint, migrate, tests with DB, and build.

## Architecture

Modular monolith with a strict layering:

1. **Pages** — `src/app/(workspace)/*/page.tsx` are `"use client"` components that call the REST API via `apiFetch` (`src/lib/api.ts`). `apiFetch` unwraps `{ data }`, throws on `{ error: { message } }`, and sends the browser's IANA zone as `X-Timezone`. `(workspace)/layout.tsx` does the auth gate (redirects to `/login`); there is no middleware. `(auth)` holds login/register.
2. **Route handlers** — `src/app/api/v1/**/route.ts`. Each export is wrapped: `export const POST = withApi(async (req: Request) => { … })` (`src/server/core/api.ts`), which maps thrown errors to the JSON error envelope. Inside: `const ctx = await requireUser()`, parse input with a local Zod schema, call a service, return `NextResponse.json({ data })`. Better Auth is mounted at `src/app/api/auth/[...all]`. Use `getRequestTimeZone(req)` (`src/server/core/request.ts`) when a result depends on the user's calendar day.
3. **Services** — `src/server/modules/<domain>/<domain>.service.ts` (all `import "server-only"`). Every function takes `UserScope` (`src/server/core/scope.ts`, `{ userId }`) as its first argument and **must filter every query by `userId`**. Per-user isolation is enforced here, not by the DB (see `tests/data-isolation.test.ts`). Before storing any cross-entity reference (chunk, module, path id), call the matching `assertChunkOwned` / `assertModuleOwned` / `assertPathOwned` from `src/server/core/ownership.ts`. Throw `AppError` subclasses from `src/server/core/errors.ts`.
4. **Pure logic** — deterministic, DB-free helpers sit beside services and are what the unit tests cover: `roadmap/progress.ts` (rollups, DAG cycle detection), `sessions/timer.ts` (elapsed time, capped at `MAX_UNBROKEN_SECONDS`), `revisions/spaced-repetition.ts`, `revisions/grading.ts` (quiz answer grading), `analytics/streak.ts` (streak over day keys), `export/ics.ts` (RFC 5545 escaping), `github/markdown-compiler.ts`, `core/crypto.ts`. Keep new business rules in this style.

### Time and days (`src/lib/time.ts`)
"Day" always means the user's calendar day in their IANA zone, never the server's zone or UTC. Use `toDateKey(date, tz)`, `addDaysToKey`, `dayBoundsInZone(dateKey, tz)` (DST-aware UTC instants, end-exclusive), and `weekdayLabel`. The zone comes from the `X-Timezone` header via `getRequestTimeZone`, defaulting to UTC.

### Core (`src/server/core`)
- `db.ts` — single `pg` Pool cached on `globalThis` in dev; exports `db` and `pool`. Connection settings come from `db-config.ts` (pure, shared with `drizzle.config.ts`): TLS required for non-local hosts, `sslmode` stripped from the URL, `DATABASE_MIGRATION_URL` for migrations, and a pool size of 5 by default.
- `auth.ts` — Better Auth config (Drizzle adapter, auth endpoint rate limit); `requireUser()` reads the session.
- `api.ts` — `withApi` route wrapper. `errors.ts` — `AppError` hierarchy and `handleApiError`.
- `ownership.ts` — `assertChunkOwned`, `assertModuleOwned`, `assertPathOwned`.
- `validation.ts` — `httpUrlSchema` (http/https only) for any user-supplied link.

### Data model
Supabase: `public` tables are locked down by migration `0001_supabase_public_schema_lockdown.sql` (RLS on, grants to `anon`/`authenticated` revoked), because Supabase exposes `public` through its REST API. **Every new table needs `ALTER TABLE … ENABLE ROW LEVEL SECURITY` in its migration.**

Drizzle schema is split by domain under `src/server/db/schema/` and re-exported from `schema/index.ts`. Migrations live in `src/server/db/migrations`. The learning hierarchy is `Goal → Path → Module → Chunk → Activity` (`schema/roadmap.ts`), with chunk prerequisites forming a DAG (`chunk_dependencies`). Notable constraints: at most one open (non-COMPLETED) study session per user (partial unique index `uq_sessions_one_open_per_user`); one revision schedule per (user, chunk), which carries `ease_factor`. The Better Auth `sessions` table is unrelated to study sessions (`studySessions` in `schema/study.ts`).

### Concurrency
Structure writes (sort order, slugs, dependency cycle checks) run inside a transaction that takes `pg_advisory_xact_lock(hashtext(userId))` (`lockUserTree` in `roadmap.service.ts`). Quiz attempt + schedule update commit together, and the schedule is an upsert.

### AI (`src/server/modules/ai`)
Provider-agnostic. `ai.service.ts` is the only file features call. It goes through `runAi`, which picks the provider and model, then calls the adapter. Adapters live in `providers.ts` (Anthropic and Gemini, both behind the `LlmProvider` interface). `config.ts` chooses them from `AI_PROVIDER` (`anthropic` by default, or `gemini`) and `AI_MODEL_FAST` / `AI_MODEL_QUALITY`. Defaults are `claude-haiku-5-5` (fast) and `claude-sonnet-5-5` (quality). A missing API key for the chosen provider fails with `AI_NOT_CONFIGURED` before any quota is used. Chat sends real multi-turn messages, with mentor instructions in the system prompt. Each call goes through `reserveAiCall` (per-minute quota counted from `ai_usage_logs` in Postgres, row written before the call so failures count) and `completeAiCall` (best-effort token logging). Structured output is validated with Zod schemas in `ai/schemas.ts`. AI produces **editable drafts** (`POST /api/v1/paths/import-draft` creates a whole roadmap in one transaction) and must never mark chunks complete on its own.

### GitHub
OAuth requires a `state` cookie round-trip (`oauth/start` sets it, `oauth/callback` checks it in constant time) or a fine-grained PAT. Tokens are encrypted at rest. Pushing is explicit (preview → push). Each day's preview includes only opted-in notes edited that day, so commits stay incremental. Pushes are atomic (Git Data API) and fast-forward only. An identical tree is rejected as "nothing to push". The commit is recorded as SUCCESS even if the DB write after it fails.

## Conventions
- Import alias `@/*` → `src/*`.
- Validate all request input with Zod in the route handler; services assume validated input.
- Responses are `{ data }` on success or `{ error: { code, message, details? } }` on failure.
- List endpoints return summaries; fetch a single resource for large bodies (e.g. `GET /api/v1/notes/[id]` for note content).
- `next.config.ts` sets `output: "standalone"` and baseline security headers. The `Dockerfile` runs as a non-root user; `.dockerignore` keeps `.env*` out of the build context.
