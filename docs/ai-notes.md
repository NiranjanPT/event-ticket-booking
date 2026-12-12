# AI notes

A running log, by phase, of where AI output was corrected, rejected or challenged. It is the source for the README's "My AI Usage" section.

## P0

- Nothing Claude produced was corrected or rejected in this session. Claude raised three gaps before writing the spec, and
  Niranjan chose the recommended option each time:
  - The P0 prompt said "12 endpoints in the brief". The brief has 11, and health makes 12. GET /api/events/:id was not added.
  - All 400s other than ticket and seat counts use VALIDATION_ERROR with field details.
  - An admin may edit an event that has already started.
- Mistake caught in Claude's own verification: the first four P0 commits (f21c4ad, f9980b5, 3455575, 4d05855) have only
  **one** blank line before the co-author trailer, not two. `git commit -F -` uses `--cleanup=strip` by default, which
  collapses consecutive blank lines. They were already pushed, so they were left as they are (no amend or force-push).
  From the P0 handoff commit on, commits use `git commit --cleanup=verbatim -F -`. The trailer is still recognised in all of them.

## P1

- Niranjan changed four points in Claude's P1 plan and chose these options:
  - `systemClock` is test-driven rather than written in the scaffold chore. Claude pointed out that it would otherwise never run in tests and would fail the function-coverage threshold.
  - helmet + CORS got a red/green pair instead of a chore commit.
  - 500 errors are logged with `console.error`, and a test covers it.
  - The smoke test uses his Atlas `.env`.
- Claude's first approach to the MongoDB binary was rejected. Claude let mongodb-memory-server download its default 8.3.16, which timed out twice (`ETIMEDOUT`), and offered workarounds. Niranjan instead pinned the version to **8.2.5**, which he already had installed. He chose to point `MONGOMS_SYSTEM_BINARY` at that binary per machine and never commit the path, so local tests and CI use the same version.
- Claude deviated from the approved plan: the plan said `cors({ origin: corsOrigin })`, but the test showed that a plain string makes the cors package send the configured origin back to every caller. The code uses `origin: [corsOrigin]` instead (D15). This is recorded here because it differs from what was approved.
- Claude's mistake: a "missing env vars" check ran the built `dist/server.js` with three variables unset. `server.ts` loads `dotenv/config`, so it refilled them from the real `backend/.env`. The server then started against Atlas before Niranjan had been asked, as the plan required. Claude stopped it within minutes. It only connected, because there are no routes that touch the database, and `.env` was never read or printed. The check was redone by calling `loadEnv({})` directly. Lesson: never run `dist/server.js` as a probe, because dotenv always reads `.env`.
- Atlas then became unreachable (TCP 27017 timeouts). Niranjan chose to run the smoke test against a throwaway local mongod 8.2.5 with `MONGODB_URI` overridden inline.
- Claude found the TypeScript 7 / typescript-eslint peer conflict before installing and pinned TypeScript to `~6.0.3`.

## P2

- Before writing the plan, Claude found two version conflicts and asked about them. Niranjan chose the recommended option each time:
  - The current create-vite template ships oxlint + TypeScript 7. The frontend uses ESLint + TypeScript ~6.0.3 instead, like the backend.
  - jsdom 31 needs Node ≥24.15, and the local Node is 24.14. jsdom is pinned to ^29.1.
- Niranjan changed two points in Claude's approved plan:
  - **No `npm ci` in `backend/` locally.** The plan had Claude reinstalling an unchanged backend on a flaky network. Lint, typecheck and coverage ran on the existing node_modules instead.
  - **Explicit `MONGOMS_DOWNLOAD_DIR` in CI.** Claude had planned to cache `~/.cache/mongodb-binaries` and rely on mongodb-memory-server's default download dir, which Claude had checked in the library source. Niranjan pointed out that P1's download went to `node_modules/.cache`. The job now sets the directory and caches that exact path (D17).
- Claude's push failed (`curl 52 Empty reply from server`). As instructed, Claude stopped after one attempt, and Niranjan pushed by hand.
- Claude deviated from the plan, for the better: it planned to replace oxlint by hand, then found create-vite's `--eslint` flag, which produces the agreed toolchain directly.
- Claude did not write down a CI result. Niranjan's report of the run reached Claude with its `<green/red>` placeholders still in it, so the handoff marks the result as not reported instead of guessing.

## P3

- Before planning, Claude raised three points the SPEC left open:
  - Login validation: Niranjan chose Claude's recommendation, two non-empty strings with no email format check.
  - Uniqueness: Niranjan chose Claude's recommendation, the unique index only with no pre-check.
  - Passwords over 72 bytes: **Claude's recommendation was rejected.** Claude suggested only documenting bcrypt's 72-byte limit.
    Niranjan chose to reject such passwords with a 400, so a SPEC change (A-26) came first.
- Niranjan added a point when approving the plan: `trim`/`lowercase` on the User model's email (defence in depth for the seed script), driven
  by a test that writes through the repository. Claude added a second case with surrounding spaces, so that a failing test also asks for `trim`.
- Niranjan asked to see every red run before its commit. Claude showed each one in chat.
- Claude deviated from the approved plan in three places, each explained in the P3 handoff:
  - The JWT wiring moved into green 7 so that the container still typechecked.
  - The login schema has no `toLowerCase()`. Mongoose applies the model's setters to query filters, so the mixed-case login test already passed in red 10.
  - There is no refactor commit.
- Claude's mistakes:
  - **The red 7 commit was chained behind an ungated test run.** That run printed "no tests" (the drive-letter problem below), and the commit still went through.
    The committed test was correct, and the rerun showed the expected `service.login is not a function`. From then on, red runs and commits were separate steps.
  - **The handoff was committed with its text duplicated** (44ef119). A scripted edit put `` $` `` into a JavaScript `String.replace` replacement, and JavaScript expands it
    to the whole text before the match. Claude caught it in its own check of the commit size. It fixed it in a new commit (f97ce49), with no amend, and checked
    every other file it had edited the same way. Lesson: use a replacement function, or the editor, for text that contains `$`.
- Claude found the cause of the intermittent Vitest failures (and probably P2's "no tests" flake). A lowercase `c:\` working directory makes the test
  files load a second copy of Vitest. It ran 8/8 failures from `c:\` against 0/8 from `C:\`. The permanent fix is left for Niranjan to decide.

## P4
- Claude found that Niranjan's requested fix ("normalise the root in the Vitest configs") could not work. It showed the evidence: `process.chdir`, `root`
  and a worker `execArgv` in the config all still failed. Only the case of the path used to load Vitest's own entry file mattered. Niranjan then chose a
  launcher script over documenting the problem.
- Claude raised a trap the prompt didn't mention: tokens issued on real time but verified on a FakeClock would turn into surprise 401s once later tests move the
  clock. Niranjan chose to inject the Clock into `JwtTokenIssuer` (one extra red/green pair).
- Niranjan approved the plan on two conditions: show every red before committing it, and stop if any hostile-token case passed in red. All 13 failed (7 with
  500, 6 with 200), and each red was shown before its commit.
- Claude deviated from the plan in five small places, each explained in the P4 handoff: an extra "no subject" case, a zod schema instead of a hand-written
  guard, the verifier interface gaining `| null` only in green C, a separate test app for `requireAdmin`, and one refactor commit.

## P5
- Niranjan approved the plan as written. Claude raised one trap during planning: `buildTestApp()` could not default to a FakeClock, because the
  existing login test checks its token with plain `jwt.verify` against real time, and test files may not be edited to pass. The default stays real time,
  and event tests pass their own FakeClock.
- Claude's mistakes, all caught before a push:
  - **Lint failed after the red #5 commit.** The test used `const { name: _name, ...withoutName }`, which `no-unused-vars` flags. Claude did not edit the
    committed test. It added `ignoreRestSiblings: true` in a separate `chore(lint)` commit before the green. Lint should run before a red commit too.
  - **Typecheck failed on the first green #3 attempt.** `HydratedDocument` didn't carry the timestamp fields. It was fixed before the commit by declaring
    `createdAt`/`updatedAt` on `EventFields`.
  - **Scripted edits with Python wrote CRLF line endings** into four files. Git normalised them in the commit. Claude restored LF in the working copy and
    used the editor or Node from then on.
- Claude deviated from the plan in small, explained places (P5 handoff, "Changes from the plan"):
  - the factory came later,
  - `toEvent` is exported,
  - green #11 carried a bare filter because the port required it,
  - Prettier formatting got its own commit.
- Before green #12, Claude checked that the tiebreak test really fails without `_id` in the sort (`['SECOND', 'FIRST']`), so the test is not decorative.

## P6
- Before planning, Claude asked about three things SPEC left open: how strictly to parse prices, whether to trim search terms, and what to do with
  unknown query params. Niranjan chose digits only, trimming and ignoring.
- **Niranjan added a rule Claude's plan missed.** A digit string such as `"99999999999999999999"` passes `/^\d+$/` but loses precision as a number.
  Niranjan required a 400 through `Number.isSafeInteger`, recorded in SPEC 3.1 too.
- **A test gap in Claude's plan.** No planned test exercised `!== undefined` for price bounds, because `minPrice=0` matches every event anyway. Claude added a
  `maxPrice=0` case to red #17 and showed it fails against a truthiness check before committing it.
- **Claude's slip, caught before a commit:** running Vitest with `--reporter=json` to count tests wrote a `backend/.vitest/` report into the
  repo. Claude deleted it and checked the working tree was clean.
- Claude skipped the optional `listUpcoming → search({})` refactor. Both already share one repository method, so it would have added churn for no gain.

## P7
- Before writing any code, Claude asked Niranjan three design questions: where the ticket rule lives, when the rollback test goes red,
  and how to make the insert fail. Niranjan chose both layers for the rule, **overrode Claude's recommendation** to keep the fix as one
  commit (as the playbook says), and split it into atomic update → rollback red → transaction, so each mechanism has its own red.
  Niranjan accepted `vi.spyOn` over a DI seam.
- **Niranjan added conditions at plan approval:** the rollback spy is restored after each test and lives in its own file, every red is shown
  before its commit, and work stops if transactions surface errors. Claude showed all 12 reds. Nothing surfaced from the transactions.
- **Claude's plan predicted the wrong number for one red.** It said 4b would show "seats 4", but that test books 2 tickets, so the red was seats 3.
  The real number went into the commit body.
- **Claude's slip, caught before a commit:** an apostrophe in a comment inside an inline shell script broke the quoting during M1's green. The red
  commit had already landed. Claude checked that the working tree was clean and wrote the model file with the editor instead.
- Claude dropped the `tx` parameter it had planned for `findById`, because no test needed the diagnosis read to be transactional. The handoff records the change.

## P8
- Before writing any code, Claude asked three questions: one or two layers for the seat rule, where the cancel concurrency test goes in the history,
  and whether `seats` needs an upper bound. Niranjan chose two layers and the endpoint's red, and **rejected Claude's recommendation of no cap**.
  `seats` is now capped per request.
- **Niranjan changed the plan at approval:** the cap is **10 000**, not the 100 000 Claude proposed. The optional bookings index (E1) is included.
  Every red is shown before its commit, especially C6 and D4, and work stops if D4 doesn't behave as predicted with the transaction. Claude showed every
  red. D4 behaved as predicted (409, check called twice).
- **Claude's slip:** A1's green was committed in the same shell command as the Prettier check, so it went in with two badly formatted files. It was fixed
  in a separate `chore` commit (0fe5a47), not amended, and Prettier has run before every commit since.
- **Claude's slip:** the D0 refactor message says "six constructions", but there were seven. The code is right, and the handoff records it.
- Claude regrouped the cancel unit steps from the plan (the 404 cases moved into C1's red) rather than write a red that would already pass. It also added
  one unplanned refactor that makes `tx` required in `ConfirmedBookingCheck`. Both are recorded in the handoff.
- `npx vitest` run directly hit the D21 drive-letter problem (every file collected 0 tests) while Claude counted tests for the handoff. The counts were
  taken again through `npm test`.

## P9
- Claude did the self-review during planning (read-only) and put its findings table in the plan, so one approval covered the seed and the fixes.
  Before writing the table it read body-parser's source to confirm that a body over 100 kB reached the 500 branch (R1), rather than assuming it.
- **Niranjan overrode Claude's recommendation on R11.** Claude proposed documenting the login timing gap (an unknown email skipped bcrypt).
  Niranjan required a fix: a dummy hash computed once at the same cost, a deterministic red from a recording fake hasher (calls, not timing),
  a SPEC entry (A-31) and a decision (D48).
- **Niranjan approved one test without a red** (R4, the uncovered rethrow in `mongo-user.repository.ts`), on condition that its commit body
  says plainly that it is a characterisation test.
- **Claude's slip:** the S1 red's commit body says "24 cases", but the file has 20 tests. The number was written before the run that counted
  them. It is recorded in the handoff, not amended.
- **Claude's slip:** a `python - <<'PY' … || node -e` one-liner hung on Windows (the `python` stub waited on stdin) and had to be stopped. The
  file was checked unchanged, and the edit was redone with the editor.
- **Claude misread a progress line:** a `grep` over live Vitest output caught "31 passed (32)" after R5. A rerun with the exit code captured
  showed 32/32 files and 416/416 tests. Runs were captured to a file from then on.
- Claude's first R1 green left three unreachable early returns (91.66% statements in that file). Coverage exposed them, and a separate
  refactor replaced them with one type guard. That brought the backend to 100% on every coverage metric.
- Claude ran the seed script only against an in-memory replica set. The local `.env` holds a real `MONGODB_URI`, so every variable was set
  explicitly and the scratch script refused any URI that was not local.

## P10
- **Niranjan changed the plan at approval:** Claude had planned `retry: 1` for every query. Niranjan required retries only for network
  errors and 5xx, at most 2, never for a 4xx, with the predicate in `src/api/retry-policy.ts` and its own red/green (D54).
- **Claude repeated a P9 slip:** a stray `python3 -` in a chained Bash command waited on stdin and hung. Claude stopped the task and checked
  that only the preceding commit had run (the canBook green). It added the next test with the editor instead.
- **Claude's plan had the login page navigate after success.** While writing the green, Claude saw that this would race `GuestRoute`'s own
  redirect, so `GuestRoute` now sends the user to `state.from`. The handoff records it as a change from the plan.
- **Claude's plan predicted the wrong red for step 8** (a failed assertion). The red was a missing module (`./api-error`). In three reds
  (steps 9, 11 and 14), some cases already passed. Each commit body says which cases and why; no test was weakened.
- **Claude's first draft of the login validation test waited on an internal element id** (`#login-email-error`). Claude changed it to wait
  on `aria-invalid` before the red commit, so the test doesn't depend on markup ids.
- **The ICU format surprised Claude:** Node 24 writes `24 Dec, 2026` for en-IN. Claude checked the real output before writing the test and
  built the string from `formatToParts`, so the format is the same on every ICU version.
- **Claude's smoke check was cut short:** this machine could not reach Atlas (ETIMEDOUT on 27017), so the signed-in checks were not done.
  Claude also found that stopping the `npm run dev` shells on Windows left the tsx and vite processes running. It identified them by port
  and command line, and stopped only those.
