# Event Ticket Booking: Claude Code build playbook (11 to 13 Dec)

## How to use this playbook (same routine as SeatLock)
1. `CLAUDE.md` sits in the repo root and this file in `docs/`, both committed first. Claude Code reads
   `CLAUDE.md` every session, so each prompt already knows the stack, decisions D1 to D12, the TDD protocol and the git rules.
2. Open VS Code on `C:\dev\event-ticket-booking`, then run `claude` in its terminal.
3. **One P-prompt per conversation.** Start a new conversation (`/clear` or **+**), press **Shift+Tab** until
   you're in **Plan mode**, then paste the **session starter** below with the P number filled in.
4. **Check the plan** against the "Plan must include" line under that P. If anything is missing or odd, ask
   Claude Code to fix the plan, or paste the plan into the claude.ai chat for a second look. Then approve it.
5. Approve it in **normal mode** (not auto-accept), so you see every edit. Watch each RED run fail **for the
   right reason** before Claude Code commits it.
6. When the Definition of Done table appears:
   - run `git log --oneline -15` (you should see `test:` then `feat:` pairs),
   - check CI in the GitHub Actions tab,
   - run the **"Explain it"** prompt,
   - then start a new conversation for the next P.
7. Each P has a time estimate. If a P runs over by 50%, stop and look at the "If you fall behind" list in the plan doc.

> Every session's history is saved automatically under `%USERPROFILE%\.claude\projects\`. These files go,
> **unedited**, into `prompts/` at the very end. Don't delete conversations.

### Session starter (paste in Plan mode, fill in `<n>`)
```
Task: implement P<n> exactly as specified in the "P<n>" section of docs/CLAUDE-CODE-PROMPTS.md.
Read first: CLAUDE.md (Decisions D1-D12, TDD protocol, Git rules, Definition of done), docs/SPEC.md,
the latest docs/progress/P*.md handoff, and the P<n> section.
Plan: list the behaviours in red -> green order, each with its test file and the expected failure reason,
then the files you will create or change, then anything in SPEC that is ambiguous for this P (ask, don't guess).
Do not write code until I approve the plan.
```

---

## Day 0: Fri 11 Dec (evening). Foundation and live skeleton

### Before P0 (by hand, 10 min)
```powershell
mkdir C:\dev\event-ticket-booking; cd C:\dev\event-ticket-booking
git init
mkdir docs, .local
# copy CLAUDE.md into the root and this file into docs\
# paste the full text of the assessment PDF into .local\brief.md
git add CLAUDE.md docs/CLAUDE-CODE-PROMPTS.md
git commit -m "docs: project context and build playbook"
git remote add origin https://github.com/NiranjanPT/event-ticket-booking.git
git push -u origin main
code .
```

### P0 · Spec, repo conventions, README skeleton (≈45 min)
```
Read .local/brief.md (the assessment) and CLAUDE.md. No application code in this prompt.
1. Create .gitignore (node_modules/, dist/, coverage/, .env, .env.*, !.env.example, *.log, .local/, notes/),
   .gitattributes (* text=auto eol=lf, *.png binary), .editorconfig (lf, utf-8, 2 spaces, final newline).
2. Create docs/SPEC.md with:
   - endpoint table (method, path, auth public/user/admin, request body, success status + body, error codes)
     covering all 12 endpoints in the brief plus GET /api/health;
   - data model for users, events, bookings with constraints (from CLAUDE.md D6/D7);
   - business rules BR-1..BR-5 from the brief, each with its error code;
   - decisions on ambiguities (reason in one line each):
     GET /api/events is protected (brief lists it under Protected); event code trimmed + uppercased, duplicate in
     any case -> 409 EVENT_CODE_TAKEN; events can't be created/moved into the past -> 400; PUT can't change
     seatsAvailable (D11); price changes don't affect existing bookings (price frozen in the booking);
     tickets must be a JSON integer >= 1 ("2", 2.5, 0, -1, null, missing -> 400 INVALID_TICKET_COUNT, seats
     unchanged); tickets > seats -> 409 NOT_ENOUGH_SEATS; startsAt <= now -> 409 EVENT_ALREADY_STARTED for book,
     cancel and add-seats; other user's booking -> 404 BOOKING_NOT_FOUND; second cancel -> 409 ALREADY_CANCELLED;
     add-seats needs an integer >= 1 -> else 400 INVALID_SEAT_COUNT; delete with confirmed bookings -> 409
     EVENT_HAS_BOOKINGS (D10); search: all filters AND, name/venue case-insensitive partial (regex escaped),
     category exact, from/to inclusive on startsAt, minPrice/maxPrice in paise inclusive, only upcoming, sorted
     by startsAt, 400 when from > to or minPrice > maxPrice; admins can also book; token lifetime 1 h;
     registration ignores any role field.
   - error format and the full list of error codes with HTTP status.
3. README.md skeleton, headings only: About, Live demo, Tech stack, Architecture, Getting started (backend,
   frontend), Running tests, Test report, Screenshots, API, Design decisions, My AI Usage, Known limitations.
4. docs/ai-notes.md (title + one-line purpose), docs/progress/ (with .gitkeep), notes/interview-notes.md.
Ask me about anything in the brief that contradicts these decisions before writing SPEC.md.
```
**Plan must include:** every endpoint from the brief, all 5 business rules, the ambiguity list above, and no `src/` files.

### P1 · Backend scaffold, health check, error handling (≈1.5 h)
```
Scaffold backend/ per CLAUDE.md (you run the npm commands).
1. chore: npm init; deps express mongoose bcryptjs jsonwebtoken zod cors helmet dotenv; devDeps typescript tsx tsup
   @types/node @types/express @types/jsonwebtoken @types/cors vitest @vitest/coverage-v8 supertest @types/supertest
   mongodb-memory-server eslint @eslint/js typescript-eslint prettier.
   package.json: "type":"module", engines node >=22, scripts dev (tsx watch src/server.ts), build (tsup src/server.ts
   --format esm --clean), start (node dist/server.js), test (vitest run), test:watch, test:coverage
   (vitest run --coverage), lint (eslint .), typecheck (tsc --noEmit), seed (tsx scripts/seed.ts).
   tsconfig.json (strict, ES2022, module ESNext, moduleResolution Bundler, noEmit, esModuleInterop,
   forceConsistentCasingInFileNames, include src tests scripts); vitest.config.ts (node, hookTimeout 60000,
   testTimeout 20000, fileParallelism false, v8 coverage over src/** excluding src/server.ts and src/config/**,
   thresholds lines/statements/functions 90 branches 85, reporters text + html); eslint.config.js (flat,
   @eslint/js + typescript-eslint recommended, ignore dist and coverage); .prettierrc (singleQuote, semi,
   printWidth 100); .env.example (placeholders only); tests/helpers/test-db.ts (MongoMemoryReplSet 1 member,
   connect, mongoose.connection.syncIndexes(), clearTestDb, closeTestDb); tests/helpers/fake-clock.ts;
   src/shared/clock.ts (Clock interface + systemClock).
2. TDD: GET /api/health -> 200 { status: 'ok' } through createApp().
3. TDD: unknown route -> 404 { error: { code: 'NOT_FOUND' } }; error middleware maps each AppError subclass to its
   status and code (D8) and unknown errors to 500 INTERNAL_ERROR without a stack. Test it through test-only routes
   mounted in the test, not in production code.
4. chore: src/config/env.ts (zod, error lists missing keys), src/server.ts (dotenv, mongoose connect, listen, one log
   line), helmet + cors({ origin }) inside createApp with origin from options. Build, start the built server against
   backend/.env (ask me to create it from .env.example if missing), curl /api/health, stop it.
```
**Plan must include:** separate red and green commits for steps 2 and 3, `syncIndexes()` in test-db, and `createApp(options)` with no `listen`.

### P2 · Frontend scaffold and CI pipeline (≈45 min)
```
1. chore: npm create vite@latest frontend -- --template react-ts (defaults; don't install-and-start). Install
   react-router @tanstack/react-query sonner; devDeps tailwindcss @tailwindcss/vite vitest jsdom @testing-library/react
   @testing-library/jest-dom @testing-library/user-event msw. Tailwind v4 via the Vite plugin + @import "tailwindcss";
   vitest in vite.config.ts (jsdom, setupFiles src/test/setup.ts importing @testing-library/jest-dom/vitest); scripts
   test (vitest run --passWithNoTests) and typecheck (tsc -b); vercel.json SPA rewrite to /index.html;
   .env.example VITE_API_URL=http://localhost:4000. Replace the Vite demo page with a minimal Tailwind-styled
   "Event Booking" placeholder.
2. ci: .github/workflows/ci.yml with jobs backend (npm ci, lint, typecheck, test:coverage, upload coverage artifact,
   cache ~/.cache/mongodb-binaries), frontend (npm ci, lint, typecheck, test, build), Node 22 with npm cache per
   lockfile, and deploy-api (needs both; only on push to main; curl -fsS -X POST "${{ secrets.RENDER_DEPLOY_HOOK }}").
   Use current major versions of the official actions.
3. Run every CI command locally in both apps, commit, push.
4. Then list the manual deploy steps for me (I do them): Render web service (root backend, build
   "npm ci --include=dev && npm run build", start "npm start", health check /api/health, auto-deploy off, env vars,
   deploy hook -> GitHub secret RENDER_DEPLOY_HOOK), Vercel (root frontend, VITE_API_URL), then CORS_ORIGIN on Render.
```
**Plan must include:** both CI jobs mirroring local scripts, and a deploy job gated on `main` + green jobs.

### Manual · Deploy (≈45 min)
Follow Runbook Step 4 in the plan doc: Atlas, Render, the GitHub secret, Vercel and CORS. Check that `/api/health` works live, then commit the README live links and CI badge yourself.

### P3 · Auth: register and login (≈1.5 h), if energy remains tonight, otherwise Sat 8 AM
```
Create src/modules/auth/ and set the module pattern every later module copies (D4): UserRepository interface +
MongoUserRepository (user.model.ts), PasswordHasher and TokenIssuer interfaces with bcrypt/jwt implementations,
AuthService, auth.controller.ts, auth.routes.ts, auth.schemas.ts, wired in src/container.ts. createApp options gain
jwtSecret/jwtExpiresIn so tests don't need env vars.
Behaviours (red -> green each):
- POST /api/auth/register: 201 { user: { id, name, email, role } } with no passwordHash; email trimmed + lowercased;
  duplicate email in any case -> 409 EMAIL_TAKEN; invalid email, password < 8 chars, missing name -> 400
  VALIDATION_ERROR with field details; a role field in the body is ignored (always 'user'); password stored hashed
  (unit test on AuthService with a fake hasher).
- POST /api/auth/login: 200 { token, user }; token verifies with the secret and carries { sub, role }, expiring in
  1 h; wrong password and unknown email -> the same 401 INVALID_CREDENTIALS message; invalid body -> 400.
Unit tests for AuthService with fakes; integration tests with Supertest + test-db.
```
**Plan must include:** the interfaces and container wiring, a unit test file and an integration test file, and the "same 401 for both" case.

---

## Day 1: Sat 12 Dec. Backend core (finish by 18:00)

### P4 · Auth middleware, roles, test factories (≈45 min)
```
- authenticate middleware (Bearer only): missing header, wrong scheme, bad signature, expired token -> 401
  UNAUTHORIZED; on success sets req.user = { id, role } (type augmentation in src/types/express.d.ts).
- requireAdmin -> 403 FORBIDDEN for role user.
  Test both through test-only routes mounted in the test app.
- tests/helpers/factories.ts: createUser({ role }), tokenFor(user, secret), createEvent(overrides) writing through
  the model directly (so tests can create past or sold-out events), createBooking(overrides).
```
**Plan must include:** an expired-token case, a 403 case, and factories that bypass API validation.

### P5 · Events: create and list (≈1.5 h)
```
Create src/modules/events/ following the auth module pattern. Event model per SPEC: code (unique index, uppercase),
name, venue, category enum concert|conference|sports|theatre, startsAt (Date, UTC), priceInPaise (int >= 0),
seatsAvailable (int >= 0), timestamps. Response DTO uses id.
- POST /api/events (admin): 201 with the event; code trimmed + uppercased; duplicate code in any case -> 409
  EVENT_CODE_TAKEN (catch Mongo error 11000 in the repository and throw ConflictError); 400 VALIDATION_ERROR for a
  missing field, unknown category, negative or non-integer price, negative or non-integer seats, invalid date, and
  startsAt not in the future (FakeClock); user -> 403; no token -> 401.
- GET /api/events (authenticated): only events with startsAt > now, sorted by startsAt ascending; 401 without token.
From now on use npm run test:coverage in the Definition of done.
```
**Plan must include:** the 11000 to ConflictError mapping in the repository (not the service), and the clock used for "future".

### P6 · Events: update and search (≈1.5 h)
```
- PUT /api/events/:id (admin): partial update of code, name, venue, category, startsAt (must stay in the future),
  priceInPaise -> 200 updated event; malformed or unknown id -> 404 EVENT_NOT_FOUND; code used by another event -> 409
  EVENT_CODE_TAKEN, keeping its own code (any case) is fine; seatsAvailable in the body -> 400 (D11); user 403; 401.
- GET /api/events/search (authenticated) per SPEC: name, venue (case-insensitive partial, regex-escaped via
  src/shared/escape-regex.ts with its own unit tests including "C++ (live)"), category (exact), from, to (ISO,
  inclusive), minPrice, maxPrice (paise, inclusive); all filters AND; only upcoming; sorted by startsAt; 400 for
  invalid values, from > to, or minPrice > maxPrice. Register this route before /:id.
```
**Plan must include:** a test for each filter alone, one combined-filter test, and the route-order note.

### P7 · Booking and the concurrency story (≈2.5 h). The interview centrepiece
```
Create src/modules/bookings/. Booking model per SPEC: user, event, tickets, unitPriceInPaise, totalPriceInPaise,
status confirmed|cancelled, bookedAt, cancelledAt; index on user. BookingService depends on EventRepository,
BookingRepository, Clock and a UnitOfWork interface (Mongo implementation uses mongoose.connection.transaction).
Follow this exact commit story (D2):
1. Unit (fakes + FakeClock): it.each over 0, -1, 2.5, "2", null, undefined -> ValidationError INVALID_TICKET_COUNT
   with seats unchanged; tickets > seats -> 409 NOT_ENOUGH_SEATS; startsAt <= now (including exactly now) -> 409
   EVENT_ALREADY_STARTED; unknown event -> 404; total = unit price x tickets; stored booking has user, event,
   tickets, unit and total price, bookedAt from the clock, status confirmed.
2. Integration POST /api/events/:id/book { tickets }: 201 with the full booking; seatsAvailable decreased in the DB;
   invalid count -> 400 and DB seats unchanged; 401 without token. Go green with the SIMPLEST implementation
   (read event, check, save). It is deliberately naive.
3. RED: integration test with 5 seats and 10 parallel book-1 requests from different users (Promise.all) -> exactly
   5 x 201, 5 x 409 NOT_ENOUGH_SEATS, seatsAvailable 0, 5 bookings in the DB. Run it against the naive code and show
   me the failure (if it passes by luck, raise to 50 requests until it fails reliably). Commit
   "test(bookings): prove booking never oversells under concurrent requests" with the observed failure in the body.
4. GREEN: replace with the atomic conditional findOneAndUpdate + booking insert in one transaction; take the unit
   price from the returned event document. Commit "fix(bookings): make seat decrement atomic to prevent
   overselling". Run the concurrency test 5 times in a row to prove it is stable. If transactions give write-conflict
   errors, stop and show me before using Plan B (D2).
5. Refactor only if useful.
```
**Plan must include:** the 5-step story with the naive green **before** the concurrency red, and the `UnitOfWork` interface.

### P8 · Add seats, my bookings, cancel, delete event (≈2 h)
```
- POST /api/events/:id/add-seats { seats } (admin): integer >= 1 -> 200 updated event via atomic $inc; 0, negative,
  decimal, string -> 400 INVALID_SEAT_COUNT; event started -> 409 EVENT_ALREADY_STARTED; unknown -> 404; user -> 403.
- GET /api/bookings/me: only the caller's bookings, newest first, each with event summary { id, code, name, venue,
  startsAt } or null if the event was deleted (D10); no bookings -> 200 [].
- POST /api/bookings/:id/cancel (D3): owner + confirmed + before start -> 200 with status cancelled, cancelledAt
  from the clock, seats returned; another user's booking -> 404 BOOKING_NOT_FOUND; already cancelled -> 409
  ALREADY_CANCELLED; event started (move the FakeClock) -> 409 EVENT_ALREADY_STARTED. Assert DB seats are unchanged
  on every failure.
- DELETE /api/events/:id (admin): 204; unknown -> 404; with confirmed bookings -> 409 EVENT_HAS_BOOKINGS; with only
  cancelled bookings -> 204.
```
**Plan must include:** a "seats unchanged in the DB" assertion on every failure path, and a cancel-twice test.

### P9 · Seed, self-review, hardening (≈45 min)
```
1. chore: scripts/seed.ts, idempotent (upsert by email / code): admin + demo user from SEED_ADMIN_EMAIL,
   SEED_ADMIN_PASSWORD, SEED_USER_EMAIL, SEED_USER_PASSWORD (placeholders in .env.example); 8 future events across
   all 4 categories with varied prices, one with 3 seats, one with 0 seats (sold out).
2. Review the backend as a strict Incubyte reviewer: SOLID violations, business logic in controllers, mongoose or
   Date.now() in services, every SPEC rule without a test, naming, dead code, error codes that differ from SPEC.
   Show a findings table (severity, file, fix) and STOP. After my OK: behaviour fixes as red/green, others as refactor.
3. Print the coverage summary. Update docs/SPEC.md if anything changed (docs commit).
```
Then by hand: point `backend/.env` at Atlas and run `npm run seed` once.

### P10 · Frontend foundations and auth (≈2 h, Sat evening)
```
1. src/api/types.ts mirroring the SPEC DTOs; src/api/http.ts (fetch wrapper: base URL VITE_API_URL, Bearer token,
   parses { error: { code, message, details } } into a typed ApiError, on 401 clears the session and redirects to
   /login); src/api/auth.ts, events.ts, bookings.ts with one function per endpoint. QueryClientProvider + sonner
   Toaster in main.tsx.
2. TDD src/lib: canBook(event, now) (sold out, started, starts exactly now, bookable), canCancel(booking, now)
   (cancelled, event started, event deleted, confirmed and future), formatMoney(paise) -> "₹1,499.00",
   formatDateTime(iso).
3. AuthContext (token + user in localStorage, login, logout); Login and Register pages showing field errors from the
   API; ProtectedRoute and AdminRoute (test with MemoryRouter that a user is redirected away from admin); Layout with
   navbar (Events, My Bookings, Admin for admins only, user name, Logout).
Remove --passWithNoTests from the test script once the first test exists.
```
**Plan must include:** table-driven tests for `canBook`/`canCancel`, and an `AdminRoute` redirect test.

---

## Day 2: Sun 13 Dec. Frontend finish and submission (submit by 19:00)

### P11 · Events dashboard, search, Book dialog (≈2.5 h)
```
- useEvents(filters) with TanStack useQuery (filters in the query key): /api/events when no filter is set,
  /api/events/search otherwise. Filter bar: text (name), venue, category select, date from/to, price min/max in
  rupees (converted to paise), kept in useSearchParams; clear-filters button.
- EventCard: name, venue, category badge, date, price, seats left; Book button disabled with a reason ("Sold out"
  / "Started") using canBook. Loading skeletons and an empty state.
- BookDialog: stepper clamped 1..seatsAvailable, live total, confirm via useMutation; on success invalidate
  ['events'] and ['bookings'] + toast; on error toast the API message.
Tests: EventCard disabled states; BookDialog clamping and total; filter bar writes the URL query (msw for the API).
```
**Plan must include:** URL-synced filters, `canBook` reused (not duplicated), and invalidation after booking.

### P12 · My Bookings and Admin (≈2 h)
```
- My Bookings page: list with status badge, event name/code/date (or "Event removed"), tickets, total, booked-at;
  Cancel only when canCancel is true, with a confirm dialog; cancellation via useMutation + invalidation + toast.
- Admin page (AdminRoute): events table with Edit, Delete (confirm) and an inline Add seats field; one EventForm
  for create and edit (price typed in rupees, sent as paise; datetime-local converted to UTC ISO); API errors such as
  EVENT_CODE_TAKEN shown next to the matching field; EVENT_HAS_BOOKINGS shown as a toast.
Tests: Cancel visibility rules; EventForm rupee -> paise conversion and code error display; Add seats rejects < 1.
```
**Plan must include:** one shared form for create and edit, and field-level display of API errors.

### P13 · Design pass (≈1.5 h)
```
Restyle without changing any behaviour or test: Space Grotesk for headings and Inter for body (Google Fonts link
in index.html), one indigo accent, soft distinct colours per category badge, event cards with a large date block
(DEC / 24), "Only N left" in amber when seats < 10, responsive grid 1/2/3 columns, consistent 8px spacing scale,
visible focus rings, accessible labels on every input, a friendly 404 page. Check at 375 px, 768 px and 1280 px
widths and list what you changed. All tests must stay green; commit as style:/refactor: commits.
```

### P14 · Acceptance, test report, README (≈1.5 h)
```
1. docs/acceptance-checklist.md: every endpoint, business rule and UI requirement from .local/brief.md as a checklist.
   Run the API part against the LIVE API (I'll give you the base URL and demo logins) with curl and report a
   pass/fail table. I test the UI part by hand.
2. Test report: with NO_COLOR=1 run backend test:coverage and frontend tests; save verbose output to
   docs/test-report/backend-tests.txt and frontend-tests.txt; copy backend coverage HTML to
   docs/test-report/backend-coverage/.
3. Fill README.md except "My AI Usage" and "Design decisions" (leave those headings with a TODO for me): what it is,
   live links + demo logins (placeholders), tech stack, architecture (Mermaid diagram of the layers), "How
   overselling is prevented", setup for Windows (PowerShell) and macOS/Linux, env var tables, scripts, API table
   linking docs/SPEC.md, test report links + coverage numbers, screenshot embeds from docs/screenshots/ (I add the
   files), known limitations (Render cold start ~50 s, Bearer token in localStorage vs XSS, Atlas 0.0.0.0/0).
```
Then by hand (Runbook Step 7):
- take screenshots,
- write "My AI Usage" and "Design decisions" **yourself** from `docs/ai-notes.md`,
- do a fresh-clone check,
- export `prompts/`,
- submit before 19:00.

---

## "Explain it" prompt (run after every P from P1 to P12)
```
Explain what P<n> built as if preparing me for Incubyte's technical (extend this code test-first, live) and craft
rounds: the 5 most important design decisions and the alternatives you rejected, how each business rule here is
enforced and which test proves it, what could break in production, and 5 likely interview questions with short
model answers. Then ask me 3 questions one at a time and grade my answers. Don't change any code.
```

## If something breaks
```
The command `<paste command>` fails with: <paste error>. Find the root cause and explain it in 3 lines. Fix it
following the TDD protocol if behaviour changes. Re-run until green. Never skip, weaken or delete a test.
```

## Recover a lost handoff (session closed before docs/progress/P<n>.md was written)
```
P<n> is committed but has no handoff. Read CLAUDE.md, the previous docs/progress file and inspect the P<n> commits
(git log --oneline, git show --stat, then read the files). Write docs/progress/P<n>.md in the format required by the
Definition of done, verifying every fact against the code. Commit "docs: P<n> handoff", push, and stop.
```

## Practice for the technical round (Sun night or later, no AI writing code)
```
Give me one small feature request for this codebase that an interviewer might ask in 45 minutes (for example a
maximum of 10 tickets per booking, or a waitlist when sold out). Don't write any code. After I implement it
test-first by hand, review my commits as an Incubyte interviewer would.
```
