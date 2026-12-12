# Test report

Generated on 12 Dec 2026 from commit `f6a853c` on Windows 11 (Node 24), with:

```
cd backend;  $env:NO_COLOR=1; npm run test:coverage -- --reporter=verbose
cd frontend; $env:NO_COLOR=1; npm run test:coverage -- --reporter=verbose
```

| App | Test files | Tests | Statements | Branches | Functions | Lines | Gate |
|---|---|---|---|---|---|---|---|
| Backend (Vitest, Supertest, in-memory MongoDB replica set) | 32 | 416 passed | 100% (409/409) | 100% (156/156) | 100% (123/123) | 100% (386/386) | 90% lines/statements/functions, 85% branches, enforced in CI |
| Frontend (Vitest, React Testing Library, msw, jsdom) | 24 | 213 passed | 96.87% | 90.78% | 97.10% | 97.50% | reported only |

Backend coverage measures all of `backend/src/**` except `server.ts` and `config/**`. Frontend coverage measures
`frontend/src/**` except test helpers, `main.tsx` and type declarations.

## Files

- [backend-tests.txt](backend-tests.txt): every backend test by name, with the coverage summary
- [frontend-tests.txt](frontend-tests.txt): every frontend test by name, with the per-file coverage table
- [backend-coverage/index.html](backend-coverage/index.html): backend HTML coverage report
- [frontend-coverage/index.html](frontend-coverage/index.html): frontend HTML coverage report

CI runs the same commands on every push and uploads both HTML reports as the `backend-coverage` and
`frontend-coverage` artifacts.
