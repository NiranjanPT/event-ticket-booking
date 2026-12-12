# Eventify: Event Ticket Booking System

[![CI](https://github.com/NiranjanPT/event-ticket-booking/actions/workflows/ci.yml/badge.svg)](https://github.com/NiranjanPT/event-ticket-booking/actions/workflows/ci.yml)

## About

Eventify is a full-stack event ticket booking app built test-first for the Incubyte TDD kata. Users register, log in, search
upcoming events, book tickets and cancel bookings. Admins manage events and seats.

- **Backend:** Node.js, TypeScript, Express 5 and MongoDB, with JWT authentication. 416 tests, 100% coverage.
- **Frontend:** React, Vite and Tailwind CSS, built as a single-page app. 213 tests.
- **History:** a Red → Green → Refactor git history (124 `test(...)` commits, each with a `Red:` line).

## Live demo

- App: https://event-ticket-booking-self.vercel.app
- API health: https://event-ticket-booking-7jyd.onrender.com/api/health

| Role | Email | Password |
|---|---|---|
| User | `user@eventify.demo` | `DemoUser@123` |
| Admin | `admin@eventify.demo` | `DemoAdmin@123` |

The API runs on Render's free tier and sleeps when idle, so the first request can take up to a minute. After 5 seconds the
app shows a "Server is waking up" hint.

## Features

**API:** the brief's 11 endpoints plus `GET /api/health` (full table in [API](#api)).

**The 5 business rules from the brief:**

| Rule | How | Error |
|---|---|---|
| Unique event code | Unique index on the trimmed, uppercased code, with no read-then-check | 409 `EVENT_CODE_TAKEN` |
| Ticket count: a whole number, at least 1, at most the seats left | zod in the controller and a guard in the service, then one conditional `$inc` | 400 `INVALID_TICKET_COUNT`, 409 `NOT_ENOUGH_SEATS` |
| No booking of past events | The same conditional update also requires `startsAt > now` (injected clock) | 409 `EVENT_ALREADY_STARTED` |
| Booking record | Stores the user, event, tickets, unit and total price in paise at booking time, `bookedAt` and status | n/a |
| Cancellation: owner only, before the start, once | A conditional `confirmed → cancelled` update and the seat return in one transaction | 404 `BOOKING_NOT_FOUND`, 409 `ALREADY_CANCELLED` |

**Frontend:**
- **Accounts:** registration and login forms.
- **Events:** an upcoming-events dashboard with responsive cards.
- **Search and filters:** name, venue, category, dates and price. The filters live in the URL, and on phones some fold behind a "More filters" toggle.
- **Booking:** a Book button with a ticket stepper. It is disabled when the event is sold out or has started.
- **My Bookings:** your bookings, with Cancel on the ones that can still be cancelled.
- **Admin page:** create, edit and delete events, and add seats.

## Tech stack

| Area | Choice |
|---|---|
| Backend | Node 22+, Express 5, TypeScript (strict, ESM), Mongoose, zod, jsonwebtoken, bcryptjs, helmet, cors |
| Frontend | React, Vite, TypeScript, Tailwind CSS v4, React Router, TanStack Query, sonner |
| Tests | Vitest, Supertest, mongodb-memory-server (a real one-member replica set), React Testing Library, msw |
| Infrastructure | MongoDB Atlas, Render (API), Vercel (SPA), GitHub Actions |

## Architecture

Each feature module (`auth`, `events`, `bookings`) has the same layers. The wiring happens only in `container.ts`.

```mermaid
flowchart LR
  R[routes] --> C[controller<br/>zod, HTTP only]
  C --> S[service<br/>business rules]
  S --> P[[repository port]]
  S --> U[[UnitOfWork port]]
  S --> K[[Clock port]]
  M[Mongo repository] -. implements .-> P
  MU[Mongo UnitOfWork] -. implements .-> U
  M --> DB[(MongoDB)]
  MU --> DB
  CT{{container.ts}} -. wires .-> C & S & M & MU
```

Each module has the files `<feature>.routes`, `.controller`, `.service`, `.repository` (the port), `mongo-<feature>.repository`
(the adapter), `.model` and `.schemas`.

**Dependency inversion (D5).** Services depend only on interfaces and never import mongoose or call `Date.now()`. Repositories,
transactions (`UnitOfWork`), hashing, tokens and the `Clock` are injected. Unit tests swap in fakes and a `FakeClock`, so time rules
such as "already started" are tested exactly. Integration tests run the real stack through Supertest against a real `mongod`.

## How overselling is prevented

A naive read-check-save lets two concurrent requests take the same last seats. Booking is instead one atomic conditional update:

```ts
Event.findOneAndUpdate(
  { _id: id, seatsAvailable: { $gte: tickets }, startsAt: { $gt: now } },
  { $inc: { seatsAvailable: -tickets } },
  { returnDocument: 'after', session },
)
```

If the condition no longer holds, nothing matches, and the request fails with 409. The seat decrement and the booking insert run
in **one transaction**, so a failed insert never leaves seats taken. The history shows each step:

| Commit | Step |
|---|---|
| `fba2e5f` | Red: concurrent bookings oversold with the naive read-check-save |
| `5f364bc` | Green: atomic conditional `$inc` |
| `57c6c2c` | Red: seats stayed decremented when the booking insert failed |
| `73c27ed` | Green: decrement and insert in one transaction |

Cancel (conditional update and seat return) and delete (confirmed-booking check and delete) use the same pattern.

## Getting started

**Prerequisites:** Node.js 22.22+ and npm, Git, and a MongoDB **replica set** for running the app (transactions need one):
a free Atlas cluster works. The tests start their own in-memory replica set.

**`backend/.env`** (copy from `backend/.env.example`):

| Variable | Example / rule |
|---|---|
| `PORT` | `4000` |
| `MONGODB_URI` | `mongodb+srv://<user>:<password>@<cluster-host>/<database>?retryWrites=true&w=majority` |
| `JWT_SECRET` | at least 32 random characters |
| `JWT_EXPIRES_IN` | `1h` |
| `CORS_ORIGIN` | `http://localhost:5173` |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | demo admin (password 8+ characters) |
| `SEED_USER_EMAIL`, `SEED_USER_PASSWORD` | demo user (password 8+ characters) |

**`frontend/.env`** (copy from `frontend/.env.example`):

| Variable | Example |
|---|---|
| `VITE_API_URL` | `http://localhost:4000` (no trailing slash) |

### Windows (PowerShell)

```powershell
git clone https://github.com/NiranjanPT/event-ticket-booking.git
cd event-ticket-booking\backend
Copy-Item .env.example .env    # then fill in the values
npm install
npm run seed                   # demo accounts + 8 events; safe to re-run
npm run dev                    # http://localhost:4000/api/health

# second terminal
cd event-ticket-booking\frontend
Copy-Item .env.example .env
npm install
npm run dev                    # http://localhost:5173
```

### macOS / Linux

```bash
git clone https://github.com/NiranjanPT/event-ticket-booking.git
cd event-ticket-booking/backend && cp .env.example .env   # then fill in the values
npm install && npm run seed && npm run dev
# second terminal
cd event-ticket-booking/frontend && cp .env.example .env && npm install && npm run dev
```

**MongoDB binary for tests.** The tests pin MongoDB 8.2.5 (`backend/package.json`), and `npm install` downloads it. If that download
fails, install MongoDB 8.2.x and set `MONGOMS_SYSTEM_BINARY` to its `mongod` path for your machine (never commit it), for example
`$env:MONGOMS_SYSTEM_BINARY = "C:\Program Files\MongoDB\Server\8.2\bin\mongod.exe"`.

**Seeding the deployed database:** run the **Seed demo data** workflow (Actions tab → Run workflow). It uses the `MONGODB_URI`
and `SEED_*` repository secrets.

## Running tests

```bash
cd backend  && npm run lint && npm run typecheck && npm run test:coverage   # 90% coverage gate
cd frontend && npm run lint && npm run typecheck && npm run test:coverage   # reported, no gate
```

On Windows the test scripts go through a small launcher (`scripts/run-vitest.ts`) that fixes a drive-letter case issue with Vitest.

## Test report

Full output and HTML coverage are in [docs/test-report/](docs/test-report/README.md).

| App | Test files | Tests | Statements | Branches | Functions | Lines |
|---|---|---|---|---|---|---|
| Backend | 32 | 416 passed | 100% | 100% | 100% | 100% |
| Frontend | 24 | 213 passed | 96.87% | 90.78% | 97.10% | 97.50% |

## Screenshots

| | |
|---|---|
| ![Login](docs/screenshots/01-login.png) Login | ![Events](docs/screenshots/02-events.png) Upcoming events |
| ![Filters](docs/screenshots/03-filters.png) Filtered by category | ![Book dialog](docs/screenshots/04-book-dialog.png) Booking dialog |
| ![My bookings](docs/screenshots/05-my-bookings.png) My bookings (confirmed and cancelled) | ![Admin](docs/screenshots/06-admin.png) Admin events table |
| ![Event form](docs/screenshots/07-event-form.png) New event form | ![Mobile](docs/screenshots/08-mobile.png) Mobile (390×844) |

## API

Every endpoint is under `/api`. Errors use one shape: `{ "error": { "code", "message", "details"? } }`. Full request, response and
error details are in [docs/SPEC.md](docs/SPEC.md).

| Method | Path | Auth |
|---|---|---|
| POST | `/auth/register`, `/auth/login` | public |
| GET | `/events`, `/events/search` | user |
| POST | `/events` | admin |
| PUT / DELETE | `/events/:id` | admin |
| POST | `/events/:id/book` | user |
| POST | `/events/:id/add-seats` | admin |
| GET | `/bookings/me` | user |
| POST | `/bookings/:id/cancel` | booking owner |
| GET | `/health` | public |

## CI/CD

- **`.github/workflows/ci.yml`** runs on every push and pull request:
  - **backend:** lint, typecheck, and tests with the coverage gate. The pinned MongoDB binary is cached.
  - **frontend:** lint, typecheck, tests with coverage, and build.
  - **deploy-api:** on a push to `main`, only after both jobs pass, it calls the Render deploy hook (a secret). Render's own auto-deploy is off, so only green builds reach production.
- **Vercel** builds the frontend from the repository (`frontend/vercel.json` rewrites every path to the SPA).
- **`.github/workflows/seed.yml`** ("Seed demo data") is started by hand and seeds Atlas from repository secrets.

## Design decisions

Every decision is recorded with its date and reason in [CLAUDE.md](CLAUDE.md) (D1–D61). Highlights:
- **MongoDB (D1–D3):** chosen for fast real-database tests on Windows. Atomic conditional updates and transactions close the consistency gap.
- **Module layering (D4, D5, D18):** layers by feature module, ports and adapters, with injected `Clock` and `UnitOfWork`.
- **Money (D6):** integer paise everywhere in the API. Only the UI converts to rupees.
- **Error shape (D8):** typed errors and one error envelope.
- **Ids (D10):** another user's booking returns 404, so ids don't leak.
- **Validation (D33, D37):** ticket and seat rules in two layers. Seats are capped at 10 000 per request, because `$inc` skips model validators.
- **Auth hardening (D20, D48):** passwords over 72 bytes are rejected, and login does the same bcrypt work for an unknown email.
- **Frontend sessions (D49, D54):** one session store, and a 401 ends the session. Queries retry only on network errors or 5xx, and bookings are never retried.

## Known limitations

- **Render cold start:** the free tier sleeps when idle, so the first request can take up to a minute.
- **JWT in `localStorage`:** simple, and it survives reloads, but any XSS could read it. An httpOnly cookie with CSRF protection would be safer.
- **Atlas network access** is open to `0.0.0.0/0`, because Render's free tier has no fixed outbound IPs. Access relies on the database credentials.
- **No login rate limit:**
  - **Why not:** it needs a new library, an exact `trust proxy` setting behind Render, and a shared store, because an in-memory one resets on every deploy. bcrypt (cost 10) already slows each guess.
  - **How it would be added:** express-rate-limit keyed by IP and email, 5 attempts per 15 minutes, with a Redis store.
- **Re-seeding resets demo seats** even while demo bookings exist. A later cancel can then push seats above the seeded value.
- **The admin table shows upcoming events only,** because the brief's API has no "all events" endpoint.
- **No per-user booking limit:** one user can book every seat of an event.
- **Token lifetime:** a role change or deleted account takes effect only when the user's token expires (1 h). There is no DB lookup per request.

## My AI Usage

### Tools
- **Claude Code (in VS Code)** for implementation: tests, code, refactors, CI config, docs and the handoff notes.
- **Claude.ai** for planning: comparing designs (for example MongoDB vs PostgreSQL), writing the phase prompts, and reviewing every plan Claude Code produced before I approved it.

### How I used them
- **Project context:** [CLAUDE.md](CLAUDE.md) holds the stack, the layout, the TDD and git rules, and every decision (D1–D61). A phase playbook split the work into phases P0–P14, with one Claude Code session per phase.
- **Plan mode first:** every phase started in plan mode. I read the plan (often with Claude.ai as a second reviewer), changed it, and only then approved it.
- **Strict red/green:**
  - Claude wrote only the failing test and ran it. It showed me the red output, and committed it with a `Red:` reason.
  - Then it wrote the minimum code and ran the whole suite, lint and typecheck before the green commit.
  - From P3 on I asked to see every red before its commit.
- **Where I overrode or changed Claude's recommendations** (examples from my session notes):
  - **72-byte passwords:** Claude suggested only documenting bcrypt's 72-byte limit. I required a 400 for longer passwords (SPEC A-26).
  - **Login timing:** Claude proposed documenting that an unknown email skipped bcrypt. I required a fix: a dummy hash at the same cost, tested with a recording fake hasher (D48).
  - **Seat cap:** Claude recommended no cap on add-seats, then 100 000. I set **10 000** (D37).
  - **Split transaction commits:** Claude wanted one fix commit for booking. I split it into atomic update → rollback red → transaction, so each mechanism has its own red test.
  - **MongoDB version:** I rejected Claude's default MongoDB 8.3 download (it timed out) and pinned 8.2.5 for both local and CI.
  - **CI cache path:** I made CI set an explicit cache directory.
  - **Query retries:** I limited retries to network errors and 5xx (D54), where Claude had planned `retry: 1` for everything.
  - **Price parsing:** I added the safe-integer rule for search prices.

### AI mistakes caught
- **Test and history slips:**
  - A red commit went in behind a test run that had collected no tests.
  - Lint failed after a red commit.
  - Commit bodies had wrong counts ("24 cases" for 20 tests, "six" for seven), recorded rather than amended.
  - A green was committed with badly formatted files, then fixed in a separate commit.
- **Scripted edits:**
  - A dollar-backtick pattern in a JavaScript replacement string duplicated a whole handoff file.
  - Python edits wrote CRLF line endings.
  - Stray `python3` heredocs hung the shell (three times, including this final phase).
- **Unsafe runs:**
  - A probe of the built server read the real `.env` and connected to Atlas before I had approved it. It was stopped within minutes.
  - Stopping dev servers on Windows left child processes running. They were found by port and stopped.
- **Planning errors:** wrong predicted red output in plans, and a login redirect that would have raced the route guard.

Each mistake was fixed in a new commit (never amended or force-pushed) and logged phase by phase in my notes.

### Co-authorship and history
- **Co-author trailer:** every AI-assisted commit ends with two blank lines and `Co-authored-by: Claude <noreply@anthropic.com>`. That is 328 of 330 commits at the time of writing.
- **Where the chat history lives:**
  - The raw Claude Code session exports (`.jsonl`, unedited apart from redacted secrets, personal email and home paths) are in [prompts/claude-code/](prompts/).
  - The Claude.ai planning chat is linked in [prompts/claude-ai-planning.md](prompts/claude-ai-planning.md).

### Reflection

Claude Code wrote tests and boilerplate fast, and plan mode let me review the approach before any code existed. That review was
where most of my effort went. I corrected or overrode it on the seat cap, the 72-byte password rule, the login timing fix and the
split transaction commits. Reviewing AI output takes real time. Strict TDD paid off, because the red runs caught its mistakes before
they reached `main`. If I did it again, I would start the frontend earlier.

_Reflection drafted with Claude from my session notes and reviewed by me._
