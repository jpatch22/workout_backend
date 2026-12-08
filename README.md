# Workout Tracker

A weight-training log: track sessions, sets, and progression. Go REST API + PostgreSQL, React single-page frontend.

```
React + TypeScript (Vite, Tailwind, TanStack Query, Recharts)
        │  REST + JWT
        ▼
Go API (routers → services → tables)
        │
        ▼
PostgreSQL
```

---

## Architecture

The rule that shapes the whole codebase:

```
HTTP request → routers → services → tables → PostgreSQL
```

- **routers/** — HTTP only. Decode input, call one service method, encode the result. No business logic, no SQL.
- **services/** — all business logic and validation. Owns the error vocabulary (`ValidationError`, `ErrNotFound`, `ErrUnauthorized`).
- **tables/** — models and **every SQL statement in the project**. Nothing above this layer writes a query.

The payoff is that a new feature touches one service file and one router function. Because nothing is denormalized, the derived metrics (volume, estimated 1RM, PRs, streaks) are computed at query time, so changing a formula applies to all history instantly with no backfill.

```
backend/
├── cmd/server/main.go     bootstrap: config → db → services → routers → HTTP
├── server/server.go       the only file that knows all layers exist
├── config/                env-based config, fails fast on bad prod config
├── routers/               auth, workouts, exercises, progress
├── services/              business logic + validation
├── tables/                models + all SQL + embedded migrations
├── middleware/            auth, logging, panic recovery
└── api_test/              end-to-end tests over real HTTP

frontend/src/
├── api/                   typed API bindings (components never call fetch)
├── types/                 TS mirrors of the API's JSON shapes
├── hooks/                 TanStack Query hooks (only place server state lives)
├── pages/                 whole screens
├── components/            reusable UI + domain widgets
└── utils/                 formatting, incl. the shared estimated-1RM formula
```

---

## Running locally

Requires Go 1.24+, Node 20+, and Docker.

**1. Start Postgres**

```bash
docker compose up -d
```

**2. Run the API** (migrations apply automatically on boot)

```bash
cd backend
cp .env.example .env       # defaults already point at the compose database
go run ./cmd/server
```

The API listens on `:8080`; check it with `curl localhost:8080/api/health`.

**3. Run the frontend**

```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev
```

Open http://localhost:5173 and create an account. A catalog of ~22 exercises is seeded, so you can log a real workout immediately.

---

## Tests

```bash
# Backend: full stack against a live Postgres
docker compose up -d
cd backend && go test ./... -v

# Frontend: DOM tests, typecheck, and production build
cd frontend && npm test && npm run build
```

The backend suite drives real HTTP requests through the real router, service, and SQL layers, then asserts on the derived numbers (volume, estimated 1RM, PR flags) — including that one user can never read or modify another user's data. **It fails rather than skipping when the database is unreachable**, so a green CI run always means the API was actually exercised. Set `WT_SKIP_IF_NO_DB=1` to opt into lenient behavior locally.

The frontend suite mounts real components in jsdom and asserts on rendered output and typing behavior, most importantly that the TypeScript `estimated1RM` returns the same values as the Go implementation and the PR-detection SQL. That agreement is the kind of thing a typecheck cannot catch and a bug in it would be invisible until someone compared the chart to the log.

There is also an end-to-end script that drives a running server with curl:

```bash
./scripts/e2e.sh            # core workout journey
./scripts/e2e-settings.sh   # settings + RPE formula behaviour
```

If Docker's registry is unreachable, `backend/tools/pgtest` boots a real PostgreSQL from a downloaded binary instead, so `go test` still runs against actual SQL rather than skipping:

```bash
go run -tags tools ./backend/tools/pgtest   # leave running in one terminal
cd backend && go test ./...
```

---

## API

All routes except `/api/auth/register` and `/api/auth/login` require `Authorization: Bearer <token>`.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | Create an account, returns a token |
| POST | `/api/auth/login` | Sign in |
| GET | `/api/auth/me` | Current profile |
| PATCH | `/api/auth/me` | Update display name |
| GET | `/api/exercises` | Catalog (global + your custom) |
| POST | `/api/exercises` | Create a custom exercise |
| DELETE | `/api/exercises/:id` | Delete a custom exercise |
| GET | `/api/workouts` | Session summaries, newest first |
| POST | `/api/workouts` | Start a session |
| GET | `/api/workouts/:id` | One session with exercises and sets |
| PUT | `/api/workouts/:id` | Rename / redate / annotate |
| DELETE | `/api/workouts/:id` | Delete a session |
| POST | `/api/workouts/:id/exercises` | Add an exercise to a session |
| DELETE | `/api/workouts/:id/exercises/:weId` | Remove it |
| POST | `/api/workout-exercises/:weId/sets` | Log a set |
| PUT | `/api/sets/:id` | Edit a set |
| DELETE | `/api/sets/:id` | Delete a set |
| GET | `/api/progress/dashboard` | Stats + recent sessions + exercises |
| GET | `/api/progress` | Headline aggregates |
| GET | `/api/progress/exercises` | Exercises with training history |
| GET | `/api/progress/exercise/:slug` | Full time series for one exercise |
| GET | `/api/progress/exercise/:id/history` | Recent working sets for load suggestions |
| GET | `/api/settings` | Your preferences |
| PATCH | `/api/settings` | Update preferences (partial) |
| GET | `/api/settings/formulas` | Selectable 1RM formulas |
| GET | `/api/programs` | List your programs and progress |
| POST | `/api/programs` | Create a program with weeks, sessions, and set targets |
| POST | `/api/programs/:id/sessions/:sessionId/start` | Start the next session as a workout |
| POST | `/api/programs/:id/sessions/:sessionId/complete` | Mark an in-progress program session complete |
| POST | `/api/programs/:id/sessions/:sessionId/skip` | Skip the next program session |
| POST | `/api/programs/:id/restart` | Reset program progress while preserving workout history |

Errors always come back in one shape:

```json
{ "error": "validation_error", "message": "must be at least 1", "field": "reps" }
```

`field` is present for validation errors so the UI can point at the offending input.

### Data model

```
users ──< workouts ──< workout_exercises ──< sets
                    └──< workout_exercises >── exercises
users ──< programs ── program weeks / sessions / prescriptions
```

`sets` is the atomic unit of all training data. `exercises` holds the shared catalog (`user_id IS NULL`) plus any user-created movements. Warmup sets are excluded from volume, estimated 1RM, streaks, and PR comparisons.

A **PR** is flagged when a set's estimated 1RM beats every prior non-warmup set for that exercise across all of that user's history.

## Estimated 1RM formulas

Two formulas, chosen per user in **Settings**:

**Epley** (the default) ignores RPE:

    e1RM = weight * (1 + reps / 30)

**RPE (RTS polynomial)** reads the effort of each set. It is a polynomial regression fitted to Mike Tuchscherer's standard RTS chart:

    totalReps = reps + (10 - rpe)
    pct       = 1.0261 - 0.0242 * totalReps - 0.0004 * totalReps^2
    e1RM      = weight / pct

The RPE enters through `totalReps`: reps in reserve are treated as reps performed. So 5 reps at RPE 8 counts as 7, and the estimate reads higher than the same 5 at RPE 10 — which is the entire reason to use it. A set with **no RPE is read as 10**, the conservative direction, so an untracked set can never inflate a max or trigger a false PR.

At RPE 10 the two formulas land within a few percent of each other (the polynomial is a regression fit, not an exact inversion), so switching does not visibly jump existing numbers. Past roughly 24 total reps the polynomial would cross zero, so its output is clamped at 10%.

### Why the formula has to reach the database

PR flags and chart values are computed in SQL. Had the setting only changed the UI, a PR badge could be computed by one formula while the chart displayed the other — a bug that is essentially invisible in review. Each of the five affected queries now takes the user's formula and builds its expression from it.

The formula is defined once, in `backend/formulas`, with the SQL coefficients interpolated from the Go constants so they cannot drift. `TestFormulaImplementationsAgree` checks the Go and SQL versions against a live database across a grid of inputs, and the frontend copy in `src/utils/e1rm.ts` is pinned to the same values by unit tests. Three implementations must agree; those tests exist so they cannot silently stop agreeing.

Adding a third formula means adding one entry to `formulas.Registry` — nothing else.

---

## Migrations

SQL lives in `backend/tables/migrations/` and is embedded into the binary, so a deploy needs no separate migration step. `migrations/` at the repo root is a symlink to that directory for convenience.

Add a migration as a new numbered pair:

```bash
# 003_add_something.up.sql
# 003_add_something.down.sql
```

They are applied in order on startup and are idempotent, so restarting the server is safe.

---

## Deployment

**API (Render)** — build `go build -o server ./backend/cmd/server`, start `./server`. Set `APP_ENV=production`, a strong `JWT_SECRET`, `DATABASE_URL`, `ALLOWED_ORIGINS`, and `PORT`. On Supabase, use the pooled connection string and add `?sslmode=require`.

**Frontend (GitHub Pages)** — push a change under `frontend/` to `main` (or run the Deploy frontend workflow) to publish `frontend/dist`. The workflow reads the Pages project path, builds assets and client routes for that path, and copies the app shell to `404.html` so deep links resolve. Set `VITE_API_URL` to the deployed API.

The frontend is an installable web app. On iPhone, open the deployed HTTPS site in Safari, tap **Share → Add to Home Screen**, turn on **Open as Web App**, then tap **Add**. On Android, open the site in Chrome and choose **Install app** from the browser menu or install prompt. The service worker caches the static app shell for faster launches; workout data still requires the API connection and is never cached offline.

**CORS** — `ALLOWED_ORIGINS` must list the deployed frontend origin. Only listed origins get an `Access-Control-Allow-Origin` header.

---

## Adding a feature

The boundaries are the point. To add, say, a "bench press 1RM" endpoint:

1. `tables/progress.go` — the query that derives it.
2. `services/progress.go` — the method that wraps it.
3. `routers/progress.go` — the route that calls it.

No other layer changes. An AI-assisted session works best when each of those instructions names the file and the layer.
