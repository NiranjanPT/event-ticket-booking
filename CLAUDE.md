# Event Ticket Booking System: project context for Claude Code

This repo is Niranjan's submission for the **Incubyte TDD kata "Event Ticket Booking System"**.
Incubyte grades **how** it is built, not how much is built. They look for:
- a visible Red-Green-Refactor commit history,
- clean code following SOLID, with a clear folder structure,
- honest AI co-authorship,
- a README someone else can follow,
- a live deployment and a CI/CD pipeline.

Niranjan must be able to explain and extend every line in a live pairing interview, so prefer clear,
conventional, well-named code over clever code.
**Deadline: Sun 13 Dec 2026, 22:00 IST (target submit 19:00).**

## Repo and machine
| Item | Value |
|---|---|
| Repo | `github.com/NiranjanPT/event-ticket-booking`, branch `main`, local `C:\dev\event-ticket-booking` |
| OS | Windows 11. The human uses **PowerShell**. Your Bash tool runs **Git Bash**: use POSIX commands and forward slashes in your own shell calls, and give the human PowerShell commands when they must run something |
| Brief | `.local/brief.md` (gitignored, never commit it) |
| Source of truth | `docs/SPEC.md` > this file > `docs/CLAUDE-CODE-PROMPTS.md` > your assumptions. If the spec is silent, **ask** |

## Stack (fixed: ask before adding or swapping a library)
- **backend/**: Node 22+, Express 5, TypeScript strict, ESM (`"type": "module"`, moduleResolution Bundler).
  Uses `tsx` (dev), `tsup` (build), Mongoose, zod, jsonwebtoken, bcryptjs, helmet and cors.
  Tests use Vitest, Supertest and mongodb-memory-server (`MongoMemoryReplSet`, 1 member).
- **frontend/**: React + Vite + TypeScript, Tailwind v4 (`@tailwindcss/vite`), React Router (`react-router`),
  TanStack Query and sonner. Tests use Vitest + React Testing Library + jest-dom + user-event + msw (jsdom).
- **infra**: MongoDB Atlas M0, Render (API, deployed by a CI deploy hook), Vercel (SPA) and GitHub Actions.

## Layout
```
backend/src/app.ts             createApp(options): builds the Express app, never listens (tests import it)
backend/src/server.ts          loads env, connects Mongo, listens (excluded from coverage)
backend/src/container.ts       composition root: repositories -> services -> controllers
backend/src/config/env.ts      zod-validated env
backend/src/shared/            errors (AppError subclasses), clock, middleware, escape-regex
backend/src/modules/<feature>/ <feature>.routes|controller|service|repository|model|schemas.ts
backend/tests/unit|integration|helpers/   helpers: test-db.ts, fake-clock.ts, factories.ts
backend/scripts/seed.ts
frontend/src/api|features/<auth|events|bookings|admin>|components/ui|lib|routes
docs/SPEC.md  docs/progress/P<n>.md  docs/ai-notes.md  docs/test-report/  docs/screenshots/
notes/interview-notes.md       (gitignored, Niranjan's private interview prep)
prompts/                       raw AI chat exports, managed ONLY by the human; never read, edit or create files here
```

## Decisions (D1-D61). Record any new decision here with its date and reason.
1. **D1 MongoDB, not PostgreSQL.** The data is relational, but owner fluency and a fast real-DB test loop
   (in-memory replica set, no Docker on Windows) won within 2 days. D2 and D3 close the consistency gap.
2. **D2 Booking** is one atomic conditional `findOneAndUpdate({_id, seatsAvailable: {$gte: n}, startsAt: {$gt: now}},
   {$inc: {seatsAvailable: -n}})`, plus the booking insert, in **one transaction**. Never read-check-save.
   Plan B (only if transactions flake, and only after asking): an atomic `$inc` without a transaction, then a
   compensating `$inc` if the insert fails.
3. **D3 Cancel** is a conditional update `status: confirmed -> cancelled`, matching the owner, where the event
   hasn't started. It runs with `$inc` (seats returned) in the same transaction, so a second cancel matches
   nothing (409).
4. **D4 Layers by feature module**: routes -> controller -> service -> repository interface -> Mongoose implementation.
   Wiring happens only in `container.ts`. Controllers translate HTTP only (one handler about 15 lines).
5. **D5** Services never import mongoose and never call `Date.now()`. Time comes from an injected `Clock`
   (`systemClock` in production, `FakeClock` with `set(iso)` in tests). Transactions go through a `UnitOfWork` interface.
6. **D6 Money is integer paise everywhere in the API**: `priceInPaise`, `unitPriceInPaise`, `totalPriceInPaise`, and the
   search `minPrice`/`maxPrice`. Only the UI converts to and from rupees.
7. **D7** Dates are stored in UTC (`startsAt`). Event `code` is trimmed and uppercased, with a unique index.
   Responses use `id`, not `_id`.
8. **D8 Errors**: services throw `ValidationError` 400, `UnauthorizedError` 401, `ForbiddenError` 403,
   `NotFoundError` 404 or `ConflictError` 409, each with a code. One middleware maps them to
   `{ "error": { "code", "message", "details"? } }`. Unknown errors return 500 `INTERNAL_ERROR` without a stack.
9. **D9 Auth**: JWT Bearer, 1 h, payload `{ sub, role }`. Registration always creates role `user`.
   Admins come only from `scripts/seed.ts`.
10. **D10** Another user's booking returns 404 (no id leak). Deleting an event with confirmed bookings returns 409 `EVENT_HAS_BOOKINGS`.
    Deleting an event with only cancelled bookings is allowed, and those bookings then show `event: null`.
11. **D11** `PUT /api/events/:id` can't change `seatsAvailable`. Seats change only through add-seats and bookings.
12. **D12 Tests**: unit tests (services with fake repositories and `FakeClock`) plus integration tests (Supertest + replica set,
    `syncIndexes()` after connect). Line coverage must be **at least 90%** on `src/modules/**`, enforced in CI.
    Frontend: TDD pure rules and interactions. Styling-only components need no test.
    (2026-12-11, P1: `vitest.config.ts` measures all of `src/**` except `server.ts` and `config/**`, which is stricter.)
13. **D13 Pinned toolchain versions** (2026-12-11, P1). mongodb-memory-server is pinned to MongoDB **8.2.5** in
    `backend/package.json` (`config.mongodbMemoryServer.version`), so local tests and CI run the same mongod. Locally the binary
    comes from `MONGOMS_SYSTEM_BINARY`, set per machine and never committed (the 8.3 download timed out twice).
    TypeScript is pinned to `~6.0.3`, because typescript-eslint 8.75 requires `typescript <6.1`.
    (2026-12-11, P2) The frontend uses the same toolchain: ESLint + typescript-eslint and TypeScript `~6.0.3`, from create-vite's
    `--eslint` variant, not the default template's oxlint + TypeScript 7. Reason: one linter and one TypeScript version across the repo.
14. **D14 Logging unexpected errors** (2026-12-11, P1). The error handler logs only 500s, with `console.error(err)`, so crashes show up in
    Render's logs. Expected `AppError`s and malformed JSON are not logged. ESLint's `no-console` allows `console.error` only in
    `src/shared/middleware/error-handler.ts`.
15. **D15 CORS** (2026-12-11, P1). `cors({ origin: [corsOrigin] })` takes a one-item list, not a plain string. With a list, a request
    from any other Origin gets no `Access-Control-Allow-Origin` header. With a plain string, the configured origin would be sent to every caller.
16. **D16 jsdom pinned to `^29.1`** (2026-12-11, P2). jsdom 30+ requires Node `^22.22.2 || ^24.15.0`, and the dev machine runs Node 24.14.0.
    Bump it after upgrading local Node.
17. **D17 CI** (2026-12-11, P2). The backend job sets `MONGOMS_DOWNLOAD_DIR=/home/runner/.cache/mongodb-binaries` and caches that exact path, so
    the cache never depends on mongodb-memory-server's default download dir (P1 saw `node_modules/.cache`). The cache key is the MongoDB version
    read from `backend/package.json`, so D13 stays the single source. CI never sets `MONGOMS_SYSTEM_BINARY`. `deploy-api` needs both jobs, runs only
    on push to `main`, passes the Render hook through `env:` and skips with a notice when the secret is empty. Render auto-deploy is off, so only green builds deploy.
18. **D18 Module file pattern** (2026-12-11, P3). Each port has its own interface file (`user.repository.ts`, `password-hasher.ts`,
    `token-issuer.ts`), and each adapter has its own file (`mongo-user.repository.ts`, `bcrypt-password-hasher.ts`, `jwt-token-issuer.ts`).
    The service imports only interface files, so unit tests never load mongoose, bcrypt or jwt (D5). Bodies are parsed in the controller with
    `parseOrThrow` (`src/shared/validation.ts`), which gives `details` one message per field (a missing body uses the key `body`).
19. **D19 Email uniqueness and normalisation** (2026-12-11, P3). The unique index on `users.email` is the only uniqueness check: there is no
    pre-check, and `MongoUserRepository` maps error 11000 to 409 `EMAIL_TAKEN` (`isDuplicateKeyError` in `src/shared/mongo-errors.ts`).
    This is race-safe. The email is normalised twice: the register zod schema trims and lowercases it, and the User model has `trim` + `lowercase`
    (defence in depth, requested by Niranjan), so the seed script needs no lowercasing of its own. Mongoose applies those setters to query filters too,
    so login matches any case. The login body is two non-empty strings (email trimmed), with no email format check.
20. **D20 Password hashing** (2026-12-11, P3). The bcrypt cost is injected through `createApp({ bcryptCost })`: tests use 4, production the default 10.
    A register password longer than 72 UTF-8 bytes returns 400, because bcrypt ignores the rest (SPEC A-26).
21. **D21 Vitest launcher** (2026-12-11, P4). The npm `test`, `test:watch` and `test:coverage` scripts in both apps run `node scripts/run-vitest.ts`,
    not `vitest`. On Windows, npm loads Vitest through the cwd's drive-letter case. From a `c:\` shell, the test files then import a second copy
    of Vitest (`C:\...`) and every file fails at collection. The launcher spawns Vitest's entry with an upper-case drive letter.
    A fix in the config isn't possible, because Vitest is already loaded when the config runs. Node runs the `.ts` file by type stripping, so there is no new dependency.
22. **D22 Stateless authentication** (2026-12-11, P4). `createAuthenticate(verifier)` and `requireAdmin` live in `modules/auth/auth.middleware.ts`
    and depend on the `TokenVerifier` port, never on jsonwebtoken. `JwtTokenVerifier` pins `algorithms: ['HS256']`, checks expiry with
    `clockTimestamp` from the injected `Clock`, validates the claims with zod (`sub` string, `role` user|admin) and returns `null` on any failure.
    - Every failure is one 401 `UNAUTHORIZED` "Authentication required". The header must be exactly `Bearer <token>`, with the scheme in any case.
    - There is no DB lookup per request, so a role change or a deleted account takes effect when the token expires (SPEC A-27).
    - `requireAdmin` without `req.user` returns 401 (fails closed).
    - `req.user: { id, role }` is typed in `src/types/express.d.ts`.
23. **D23 Tokens are issued on the injected clock** (2026-12-11, P4). `JwtTokenIssuer(secret, expiresIn, clock)` signs with `iat` from the clock,
    so issuing and verifying share one time source. In tests, `tokenFor(user, clock = new FakeClock())` (in `tests/helpers/factories.ts`) issues on the test's clock.
    A test that moves its FakeClock more than 1 h past the issue time must issue a new token on that clock.
24. **D24 One shared clock** (2026-12-12, P5). `createApp({ clock })` defaults to `systemClock`. `buildContainer` passes that one clock to
    `JwtTokenIssuer`, `JwtTokenVerifier` (behind `authenticate`) and every service, so token expiry and time rules share one "now".
    - `buildTestApp(clock?)` passes a FakeClock through. Without one it stays on real time, because the login test in `auth.routes.test.ts`
      checks the token with plain `jwt.verify`.
    - Tests that depend on time pass one FakeClock to `buildTestApp` and to `tokenFor`.
    - The container returns `authenticate`, and `app.ts` passes it to the routers. `authenticate` runs at router level on `/api/events`
      (every events endpoint needs a user, SPEC A-1), so an unknown `/api/events/*` path without a token gets 401, not 404.
25. **D25 "In the future" is checked in the service** (2026-12-12, P5). `EventService` throws `ValidationError` with
    `details.startsAt: "must be in the future"` when `startsAt <= clock.now()`. The rule needs the clock (D5) and is business rule A-3,
    so it doesn't belong in zod. As a result, zod field errors come first and the future check runs only on an otherwise valid body.
    P6's update reuses the check. `startsAt` accepts an offset (`+05:30`), which is stored as the same instant in UTC. A date-only string is rejected.
26. **D26 Event list order** (2026-12-12, P5). Sorted by `{ startsAt: 1, _id: 1 }` (SPEC A-28), so events that start at the same time
    always come back in the same order. The tie test inserts fixed ids in reverse order; without `_id` it fails.
27. **D27 Event model constraints** (2026-12-12, P5). These are defence in depth for writes that bypass the API (seed, factories),
    like the User email (D19):
    - `code`: unique index, `trim`, `uppercase`.
    - `category`: enum `EVENT_CATEGORIES`.
    - `priceInPaise` and `seatsAvailable`: `min: 0` plus a `Number.isInteger` validator.

    The model has no future-date rule, so `createEvent` can create started and sold-out events. `MongoEventRepository` maps error 11000
    to 409 `EVENT_CODE_TAKEN`, so there is no lookup first. Mongoose runs these validators on updates only with `runValidators: true`
    (P6 update, P9 seed upserts).
28. **D28 Event update validation and check order** (2026-12-12, P6).
    - `updateEventBodySchema` is `createEventBodySchema.omit({ seatsAvailable }).partial()`, so every create rule applies to the fields that are sent.
    - A `seatsAvailable` key is rejected through `z.never()` (`details.seatsAvailable`), not stripped, so an admin never believes a seat change was saved.
    - A refine needs at least one field (`details.body`). Unknown keys are stripped first, so `{ sponsor }` counts as empty.
    - The order 400 → 404 → 409 comes from the layers: the controller parses the body, the service checks a new `startsAt` (D25) before the
      repository call, and the repository returns `null` (unknown or malformed id, `isObjectIdOrHexString`), which the service turns into 404
      `EVENT_NOT_FOUND`. An unknown id never reaches the unique index, so 404 beats 409.
    - A-4: only a sent `startsAt` is checked, so a started event can still be edited.
29. **D29 Updates run the model validators** (2026-12-12, P6). `findByIdAndUpdate(id, changes, { returnDocument: 'after', runValidators: true })`.
    One `toCodeConflict` helper maps 11000 → 409 `EVENT_CODE_TAKEN` for both create and update, with no lookup first. Keeping its own code
    (any case) is the same document, so the index raises nothing.
30. **D30 Search** (2026-12-12, P6).
    - The list and search share one repository method, `findUpcoming(after, filters?)`, with the same sort (D26). So a search with no filters is
      the list by construction (A-16).
    - Each query field goes through `queryParam(rule)`: `''` → absent, then `z.string()` (an array from a repeated key → "must be given at most
      once"), piped into the field rule. Express 5's default `simple` query parser never builds nested objects.
    - `name`/`venue` are trimmed and capped at 100. Prices are digits only, then `Number.isSafeInteger`. Unknown params are ignored.
      These rules were agreed with Niranjan and recorded in SPEC 3.1.
    - Price bounds are compared with `!== undefined`, because `maxPrice=0` is a real bound.
31. **D31 Hand-written `escapeRegex`** (2026-12-12, P6). `src/shared/escape-regex.ts` escapes `\ ^ $ . * + ? ( ) [ ] { } |`. `RegExp.escape`
    (ES2025) exists only from Node 24, and `engines` allows Node 22.18. The repository builds `{ $regex: escapeRegex(term), $options: 'i' }`.
32. **D32 UnitOfWork and an opaque Transaction** (2026-12-12, P7).
    - `src/shared/unit-of-work.ts` defines `UnitOfWork.run(work: (tx: Transaction) => Promise<T>)`. `Transaction` is a branded interface the
      service passes along without looking inside, so services still never import mongoose (D5).
    - `src/shared/mongo-unit-of-work.ts` runs `mongoose.connection.transaction(...)` (the driver's `withTransaction`). It holds the only
      casts (`asTransaction` and `sessionOf(tx)`).
    - Repository write methods take an optional `tx` and pass `{ session: sessionOf(tx) }`. `Model.create` takes the session only in
      its array form.
    - `withTransaction` reruns `work` on a transient error (for example a write conflict), so `work` has no effects outside the
      transaction, and `BookingService` reads `now` once, before `run`.
    - Unit tests use `FakeUnitOfWork` and `FAKE_TX` (`tests/helpers/fake-unit-of-work.ts`).
33. **D33 Ticket rule in two layers** (2026-12-12, P7, chosen by Niranjan).
    - The controller parses `{ tickets: z.int().min(1) }`.
    - `BookingService` guards `Number.isInteger(tickets) && tickets >= 1` (BR-2), which also refuses strings and null from callers that
      bypass the types.
    - Both answer with the same `INVALID_TICKET_COUNT` code, message and `details.tickets`, kept in `booking-rules.ts` (moved from `booking.schemas.ts` in P9).
    - `parseOrThrow(schema, input, failure?)` takes an optional `{ code, message }` (default `VALIDATION_ERROR` / "Request validation
      failed"). P8 reuses it for `INVALID_SEAT_COUNT`.
34. **D34 Booking is one conditional update plus a diagnosis read** (2026-12-12, P7).
    - `EventRepository.reserveSeats(id, tickets, now, tx?)` runs `findOneAndUpdate({ _id, seatsAvailable: { $gte: n }, startsAt: { $gt: now } },
      { $inc: { seatsAvailable: -n } }, { returnDocument: 'after', session })`. It returns `null` for a malformed id or when any
      condition fails. The unit price comes from the returned document.
    - On `null`, `refusalFor` does one `findById` (no `tx`) to pick the error in A-23 order: 404, then `EVENT_ALREADY_STARTED`, then
      `NOT_ENOUGH_SEATS`. The read only picks the error message and never decides a write.
    - The thrown `AppError` aborts the transaction, which has written nothing.
35. **D35 The bookings router is mounted at `/api`** (2026-12-12, P7). `createBookingRouter(controller, authenticate)` owns every booking
    endpoint whatever its prefix (`/events/:id/book` now, `/bookings/*` in P8), each route with its own `authenticate`. A router-level
    `authenticate` at `/api` would turn every unknown `/api` path into a 401.
    - It is mounted **before** the events router, so `/events/:id/book` is authenticated once, not by the events router as well.
    - Handlers read the caller through `authenticatedUser(req)` (`auth.middleware.ts`), which throws 401 when `req.user` is missing
      (it fails closed, like `requireAdmin`).
36. **D36 Why the naive booking ran without a transaction** (2026-12-12, P7). The P7 history goes naive read-check-save → concurrency red →
    atomic update (fixes overselling) → rollback red → transaction (fixes a half-done booking).
    - A read-check-save inside a transaction would also have been safe on one replica set: concurrent writers to the same document hit
      WriteConflict, which is retried. That would have hidden the race, and it would make correctness depend on retries.
    - The conditional update is correct on its own, and the transaction exists only for atomicity across the two documents.
    - Transactional conditional updates on one event can still raise transient write conflicts, which `withTransaction` retries
      invisibly. 10 concurrent requests passed 5 runs in a row with no 500s.
    - Plan B (D2) was not needed.

37. **D37 The seat rule in two layers, capped at 10 000** (2026-12-12, P8, cap and layers chosen by Niranjan).
    - `event-rules.ts` (moved from `event.schemas.ts` in P9) holds `MAX_SEATS_PER_REQUEST = 10_000`, `INVALID_SEAT_COUNT`, `SEATS_RULE` and `SEATS_CAP_RULE`.
    - The controller parses `addSeatsBodySchema` (`z.int().min(1).max(10_000)`) with `parseOrThrow(..., INVALID_SEAT_COUNT)`.
      zod's own safe-integer bound fires before `max` for 2^53, so `z.int`'s error function maps every `too_big` to the cap message.
    - `EventService.addSeats` guards with `assertValidSeatCount` and the same code (like D33).
    - The cap exists because Mongoose runs no model validators on `$inc`, so a huge value could push `seatsAvailable` past
      `Number.MAX_SAFE_INTEGER` (SPEC A-12).
38. **D38 One `addSeats` for add-seats and cancel** (2026-12-12, P8). `EventRepository.addSeats(id, seats, now, tx?)` runs
    `findOneAndUpdate({ _id, startsAt: { $gt: now } }, { $inc: { seatsAvailable: seats } })` and returns `null` for an unknown or malformed id
    or a started event (A-9 is the same rule for both callers).
    - Add-seats touches one document, so it has no transaction. On `null`, one `findById` picks 404 `EVENT_NOT_FOUND` or 409 `EVENT_ALREADY_STARTED`.
    - `events/event-errors.ts` builds `eventNotFound()` and `eventAlreadyStarted()` for every caller.
39. **D39 Cancel: a conditional update, then `addSeats`, in one transaction** (2026-12-12, P8).
    - `BookingRepository.cancel(id, userId, at, tx?)` runs `findOneAndUpdate({ _id, user, status: 'confirmed' }, { status: 'cancelled', cancelledAt })`
      and returns a `BookingRecord` (the stored booking with `eventId`, no summary).
    - On `null`, `findOwned(id, userId)` (no tx) gives 404 `BOOKING_NOT_FOUND` (unknown, malformed or another user's) or 409 `ALREADY_CANCELLED`.
    - Then `events.addSeats(eventId, tickets, now, tx)`. `null` means "started", because a confirmed booking's event can't be deleted (D40).
      The 409 aborts the transaction, which undoes the booking's update. That is what C6's red proved: without the transaction, the booking stayed `cancelled`.
    - A-23's order comes from the sequence: an already-cancelled booking fails at the booking update, before the event is touched.
    - The concurrency test (two cancels at once → one 200, one 409, seats back once) was committed with the endpoint's red. It never ran against a
      naive cancel: the conditional update was the design from the start, and the conditional update alone passes it.
40. **D40 Delete: a port owned by events, and check + delete in one transaction** (2026-12-12, P8).
    - `events/confirmed-booking-check.ts` defines `ConfirmedBookingCheck.hasConfirmedBookings(eventId, tx)`, and `MongoBookingRepository`
      implements it with `exists({ event, status: 'confirmed' })`. So events never imports bookings (DIP), and `container.ts` passes the one
      bookings repository to both services.
    - `tx` is **required**: the answer is only safe inside the delete's transaction.
    - `EventService.delete` runs inside `unitOfWork.run`: check → 409 `EVENT_HAS_BOOKINGS`, then `events.delete(id, tx)` → `false` gives 404.
    - Why this closes the race: a booking always writes the event document (`reserveSeats`), and so does the delete. The check's read sets the
      snapshot. A booking that commits after it makes the delete hit a WriteConflict, `withTransaction` reruns the work, and the second check sees the booking.
    - `events.delete-race.test.ts` makes the race deterministic. A spy on `hasConfirmedBookings` runs a whole booking request between the real
      answer and the delete. Red: 204 and an orphaned confirmed booking. Green: 409, with the check called twice.
    - The check runs first, so an unknown id that somehow has confirmed bookings would get 409, not 404. Only factories can create that state.
41. **D41 My bookings** (2026-12-12, P8). `BookingRepository.findByUser` runs `find({ user })`, sorted `{ bookedAt: -1, _id: -1 }` (SPEC A-29),
    and `populate('event')`. Mongoose sets a missing event to `null`, which the API shows as `event: null` (D10).
    - The summary is read live (current name and venue), but the price is the stored `unitPriceInPaise` (A-6).
    - `toEventSummary` lives in `bookings/event-summary.ts` for the service and the Mongo repository.
    - `createBooking` takes a fixed `id`, like `createEvent`.
42. **D42 Bookings index on `{ event: 1, status: 1 }`** (2026-12-12, P8). The delete check runs inside a transaction, and without this index it
    would read every booking.
43. **D43 Seed: idempotent upserts through the models** (2026-12-12, P9).
    - `src/seed/seed-demo-data.ts` `seedDemoData({ admin, user, now, hasher, events = DEMO_EVENTS })` upserts users by email and events by code
      (`updateOne` with `{ upsert: true, runValidators: true }`). It returns `{ users, events }` as `{ created, updated }` from
      `upsertedCount` / `matchedCount`.
    - It writes through the Mongoose models: the seed is an infrastructure adapter, not a service, so D5 doesn't apply. `now` and the hasher are
      injected (tests use cost 4, `scripts/seed.ts` passes `DEFAULT_BCRYPT_COST` 10).
    - `src/seed/demo-events.ts` holds 8 events, two per category, prices 0 to 499900 paise, one with 3 seats and one sold out.
      `startsAt` = the **IST** date of `now` + `daysFromNow` (3 to 60), at `istHour:istMinute` IST, so the demo stays upcoming with round times.
    - A re-run resets every demo field (name, venue, category, price, seats, startsAt; account name, role, password) and keeps each `_id`,
      so existing bookings still point at their event. **Consequence:** seats are reset even while confirmed demo bookings exist, and a
      later cancel adds seats above the seeded value. Acceptable for a demo reset (asked for by Niranjan).
    - TDD story: naive insert → the second-run red (E11000) → upserts → the validators red (10.5 stored) → `runValidators`.
44. **D44 Seed environment** (2026-12-12, P9). `src/seed/seed-env.ts` `loadSeedEnv()` validates `MONGODB_URI` and the four `SEED_*` keys.
    - It reuses `registerBodySchema.shape.email` / `.password`, so the demo accounts follow the registration rules (8+ characters,
      at most 72 bytes, emails trimmed and lowercased).
    - Empty counts as missing (an unset Actions secret arrives as `''`). The admin and user emails must differ, or the user upsert would demote the admin.
    - The thrown message lists keys and rule messages only, never values. `scripts/seed.ts` prints counts only, or `Seed refused: …` /
      `Seed failed: …`, with exit code 1.
45. **D45 Seed workflow** (2026-12-12, P9). `.github/workflows/seed.yml` is `workflow_dispatch` only, `contents: read`, in a `seed` concurrency
    group. It runs `npm ci` with `MONGOMS_DISABLE_POSTINSTALL=1` (no mongod download), then `npm run seed`, with `MONGODB_URI` and the
    `SEED_*` values from Actions secrets.
46. **D46 Unreadable bodies are client errors** (2026-12-12, P9, SPEC A-24). express.json()'s own errors (exposed http-errors with a 4xx
    `status` and a `type`) were reaching the 500 branch.
    - `isBodyReadError` in the error handler maps 413 to `PAYLOAD_TOO_LARGE`, and any other (415 charset or encoding, 400 aborted) to 400
      `VALIDATION_ERROR` "Request body could not be read".
    - Neither is logged. Malformed JSON keeps its own message. Body errors come before 401, because the body is read before any route runs.
47. **D47 Token claims: `sub` must be a user id** (2026-12-12, P9, SPEC section 2). `JwtTokenVerifier`'s zod claims require
    `sub` to match `/^[0-9a-f]{24}$/`.
    - A signed token with another `sub` is one more 401, instead of a CastError (500) in `/bookings/me` or cancel. It needs the secret, so it was
      unreachable by attackers, but the verifier now fails closed on shape.
48. **D48 Login does the same bcrypt work for an unknown email** (2026-12-12, P9, SPEC A-31, added by Niranjan).
    - `AuthService` hashes a dummy password once, lazily (`dummyHash ??= hasher.hash(…)`), with its own hasher, so at the production cost.
      It verifies an unknown email's password against it before throwing the same `INVALID_CREDENTIALS`.
    - The `!user` check stays, so a match on the dummy never logs anyone in. Unit-tested with a recording fake hasher (calls, not timing).
- **No rate limit on login (P9 review, R12, agreed with Niranjan).**
  - Why not: it needs a new library and a 429 code. Behind Render's proxy, `trust proxy` must be exact, or callers share one bucket or spoof
    `X-Forwarded-For`. The in-memory store resets on every deploy. bcrypt cost 10 already slows each guess.
  - It goes in the README's known limitations.
  - How it would be added: express-rate-limit keyed by IP + email, 5 per 15 min, `trust proxy` 1, and a Redis store for several instances.
- **Rule wording moved out of the schemas** (2026-12-12, P9, R5). `bookings/booking-rules.ts` and `events/event-rules.ts` hold the
  `INVALID_*` pairs, `*_RULE` messages and `MAX_SEATS_PER_REQUEST`, imported by schemas, controllers and services. Services no longer load zod.
49. **D49 One session store outside React; a 401 ends the session** (2026-12-12, P10).
    - `features/auth/session-store.ts` `createSessionStore(storage, now)`, with `get`, `save`, `clear` and `subscribe`. The default
      `sessionStore` sits on `localStorage` under `event-booking.session`. `AuthProvider` reads it with `useSyncExternalStore`.
    - Every storage call is in try/catch. If a write fails, the session lives in memory for the tab.
    - On load, malformed JSON, a wrong shape or an expired token (`lib/jwt.ts` `isTokenExpired`, reading `exp` only, with no signature
      check) count as logged out, and the entry is removed. An unreadable token counts as expired.
    - `api/http.ts` clears the store and shows a toast when a request that **carried a token** gets 401. Login and register pass
      `auth: false`, send no token, and so never end a session. The guards re-render and `ProtectedRoute` redirects to `/login`,
      with no page reload.
    - Whenever the session ends, `AuthProvider` calls `queryClient.clear()`, so the next user never sees cached data.
    - Expiry is checked on load, not on a timer. A token that expires while a tab is open is caught by the first 401.
50. **D50 Money and dates in the UI** (2026-12-12, P10). `formatMoney(0)` is `"Free"`. Any other amount uses en-IN INR (`₹1,23,45,678.00`).
    `formatDateTime(iso, timeZone?)` builds `Thu, 24 Dec 2026, 8:00 pm` from `formatToParts`, because ICU versions punctuate en-IN
    differently (Node 24's ICU 78 writes `24 Dec, 2026`). Tests pass a time zone, and the app passes none (the browser's zone).
51. **D51 Route guards and the way back** (2026-12-12, P10).
    - `ProtectedRoute` → `/login` with `state.from`. `AdminRoute` (inside it) sends a `user` to `/`. `GuestRoute` sends a signed-in
      visitor to `state.from`, or `/`.
    - Pages never navigate after login: saving the session makes `GuestRoute` redirect, so there are no two redirects racing.
    - The `Layout` navbar wraps only the signed-in pages. `*` is a 404 outside every guard.
    - `canBook`/`canCancel` (`lib/booking-rules.ts`) return `{ ok } | { ok: false, reason }`, where the reason is the button label,
      in A-23's order.
52. **D52 The API is the only validator** (2026-12-12, P10). Forms use `noValidate`.
    - `fieldErrorsOf(error)` gives `details`, shown under each `TextField` (`aria-invalid` + `aria-describedby`).
    - `formErrorOf(error)` gives the message of any other `ApiError` in a `role="alert"` `FormError`.
    - `ApiError` adds two client codes: `NETWORK_ERROR` (status 0, when fetch rejected) and `UNEXPECTED_RESPONSE` (a non-envelope
      error body, such as a proxy 502).
    - Register returns no token (A-21), so the page logs in right after. If that fails, it goes to `/login` with a toast, not an error,
      because a retry would hit `EMAIL_TAKEN`.
53. **D53 Frontend layout and tests** (2026-12-12, P10).
    - File names are kebab-case, including components (`login-page.tsx`). `auth-context.ts` (the context and `useAuth`) is split from
      `auth-provider.tsx` for react-refresh.
    - Tests sit next to the code. The test helpers are:
      - `src/test/fixtures.ts`, which includes `aToken`, a JWT-shaped string with a fake signature;
      - `record-requests.ts`;
      - `render-app.tsx`, which mirrors `main.tsx` with a `MemoryRouter`.
    - msw 3 renamed `onUnhandledRequest` to `onUnhandledFrame`. It is set to `'error'`, and no handler is installed by default.
    - `vite.config.ts` `test.env` sets `VITE_API_URL=http://api.test`.
54. **D54 Query retry policy** (2026-12-12, P10, set by Niranjan). `api/retry-policy.ts` `shouldRetry(failureCount, error)` retries only
    an `ApiError` with status 0 or 5xx, while `failureCount < 2`. TanStack passes 0 after the first failure, so this means at most
    2 retries. A 4xx is never retried.
    - It is wired as `queries.retry` in `main.tsx`. Mutations keep the default of no retry, so a booking is never sent twice.

55. **D55 Brand and design tokens** (2026-12-12, P11-P13). The app is "Eventify". Inter (text) and Space Grotesk (headings) come from a
    Google Fonts `<link>` in `index.html`, wired as `--font-sans`/`--font-display` in `index.css` `@theme`. Indigo is the only accent on slate.
    Category colours: concert violet, conference sky, sports emerald, theatre amber, each with an inline SVG icon (`components/ui/icons.tsx`, no library).
    Layout `max-w-6xl`, grids 1/2/3 columns at `sm`/`lg`. Below `md` the navbar folds one link list behind a Menu button (CSS hides it, so there is one copy).
56. **D56 Request timeout and cold-start hint** (2026-12-12, P11). `http.ts` aborts after `REQUEST_TIMEOUT_MS = 60_000` with an
    `AbortController` + `setTimeout` (fake timers control it), giving `ApiError(0, 'TIMEOUT')`. Status 0 means D54 still retries queries; mutations never retry.
    `useSlowHint(pending)` turns true after 5 s. `SubmitButton` and the skeletons then show "Server is waking up, this can take up to a minute…".
57. **D57 Filters live in the URL as typed** (2026-12-12, P11). The URL holds dates as `YYYY-MM-DD` and prices in rupees. `toEventFilters`
    converts them: `from` = local 00:00:00, `to` = local 23:59:59, both with the local offset (sent as `%2B`), rupees to paise.
    An unreadable price becomes `NaN`, so the API's 400 `details` appear under the filter (D52). The form edits a draft and writes the URL on Search,
    and it is keyed on the URL, so Clear resets it. With no filters the page lists; otherwise it searches.
58. **D58 Query keys and refreshes** (2026-12-12, P11-P12). `['events', filters]` (events page, admin table with `{}`) and `['bookings']`.
    Book: success invalidates both; a 409 stays in the dialog and invalidates `['events']`. Cancel: toast either way, then invalidate both.
    Admin writes invalidate `['events']`. 409s outside a form (cancel, delete, add seats) are toasts.
59. **D59 One Modal** (2026-12-12, P11). `components/ui/modal.tsx` is a portal, not native `<dialog>` (jsdom's `showModal` is unreliable):
    `aria-modal`, labelled by its title, Escape/Close/backdrop close it, Tab is trapped, focus goes to `[data-autofocus]` or the first non-button field and back to the opener.
    `ConfirmDialog` focuses the safe choice and makes the confirm button red. The ticket stepper clamps typed text to 1..seats left (on blur).
60. **D60 EventForm** (2026-12-12, P12). One form for create and edit. `datetime-local` is local time, sent as a UTC instant; the price is typed in rupees.
    Seats only on create (D11). **Edit sends only the fields that changed** (A-4: an untouched start time is never re-checked). API keys
    `priceInPaise`/`seatsAvailable` map to the Price/Seats fields, and `EVENT_CODE_TAKEN` (no details) shows under Code.
61. **D61 Frontend test helpers** (2026-12-12, P11). `test/api-handlers.ts`: `stubEndpoint(method, path, body, status)` records calls; `errorBody`;
    `stubEmptyPages()`, which route and auth tests call because their landing pages now load data. `renderApp` renders a hidden `LocationProbe`
    (`data-testid="location"`). Time-zone tests use `vi.stubEnv('TZ', …)` (the app tsconfig has no Node types). A test that starts a request
    waits for it to finish, or it can land in the next test's handler.

## TDD protocol (graded: follow exactly)
For every behaviour in the approved plan:
1. **RED**: write only the test(s). Run them. They must fail **for the expected reason**: a failed assertion or a
   missing function or module, not a typo or config error. Commit `test(<scope>): <behaviour>` with a body line
   `Red: <one-line failure reason>`.
2. **GREEN**: write the minimum code in `src/` to pass. Run the **whole** suite, then lint, then typecheck. Commit
   `feat(<scope>): <behaviour>` (or `fix(...)`).
3. **REFACTOR**: only when it improves names, duplication or structure. The suite stays green. Commit `refactor(<scope>): ...`.

Never commit a test and its implementation together. Never edit or delete a test to make it pass: stop and
ask me. Never add behaviour that no failing test asks for. Closely related cases may share one red commit
through `it.each`.
Non-behavioural work (scaffolding, config, CI, docs) uses `chore:` / `ci:` / `docs:` commits with no red step.

## Git rules (the history is graded)
- Work on `main`. **Never squash, amend, rebase or force-push.**
- Use Conventional Commits. Every commit you make ends with **two empty lines** and then the co-author trailer, exactly.
  Always pass `--cleanup=verbatim`, because the default `strip` mode collapses the two blank lines into one:
  ```
  git commit --cleanup=verbatim -F - <<'EOF'
  test(bookings): reject ticket counts that are not positive integers

  Red: 6 cases expected 400 but got 201.
  Cases from the P7 plan approved by Niranjan.


  Co-authored-by: Claude <noreply@anthropic.com>
  EOF
  ```
  Add no other attribution lines.
- Push only when the suite is green, at the end of each P-prompt or when asked.
- Never commit `.env`, secrets, `coverage/`, `dist/`, `.local/` or `notes/`.

## Code style
No `any`. Named exports. Lowercase file names (`event.service.ts`). Small functions with intention-revealing names.
Comments explain **why**, not what. No `console.log` in `src/` except the server start line (and `console.error` in the error handler, D14). Use zod schemas
per module (`<feature>.schemas.ts`). Build test data with the factories in `tests/helpers/factories.ts`.

## Ports and env
API on 4000, Vite on 5173.
- `backend/.env`: `PORT`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`, plus the `SEED_*` variables from P9.
- `frontend/.env`: `VITE_API_URL`.

Only `.env.example` files with placeholders are committed.

## Definition of done for every P-prompt
1. `npm run lint && npm run typecheck && npm test` passes in every app you touched (backend uses `npm run test:coverage` from P5 on).
2. All commits follow the TDD protocol and the git rules, and are pushed. Tell me to check CI in the GitHub Actions tab.
3. Write `docs/progress/P<n>.md` (the handoff):
   - commits (hash and message),
   - what exists (files, endpoints, rules, error codes),
   - decisions made or changed,
   - tests (count, and what each file covers),
   - open items for the next P.

   **Verify every fact against the code, not memory.** Commit it as `docs: P<n> handoff`.
4. Append `## P<n>` to `notes/interview-notes.md`: 3 to 5 design decisions with the rejected alternatives, and 3 likely
   interview questions with short answers.
5. Append to `docs/ai-notes.md` an honest bullet for anything I corrected or rejected in this session.
6. Finish with a short table: behaviours done, test count, coverage, commits, and anything I must do by hand.

## Things only the human does
Atlas, Render and Vercel dashboards; GitHub secrets; screenshots; the README sections "My AI Usage" and
"Design decisions"; everything in `prompts/`; the submission form.
