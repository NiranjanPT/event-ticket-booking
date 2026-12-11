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
