# FixFlow — Testing

Phase 1 has no automated test suite; verification is smoke-level: prove both
apps install, the backend boots and answers, and the frontend builds.

## Phase 1 verification steps

Run from the repository root:

```bash
node --version
npm --version
git --version

npm --prefix backend install
node --check backend/src/index.js

npm --prefix frontend install
npm --prefix frontend run build

git status --short
```

Backend startup check: start `node backend/src/index.js`, request
`GET http://localhost:5000/` (expect the Phase 1 JSON status response), then
stop the server.

## Expected outcomes

- Tool versions print without error.
- Both `npm install` runs succeed and produce lockfiles.
- `node --check` passes on the backend entry point.
- The backend listens on `PORT` (default 5000) and answers the root request.
- The Vite production build completes.
- `git status` shows only Phase 1 files — no `.env` files, no
  `node_modules/`, no `dist/`.

## Where results are recorded

Actual command output for the Phase 1 run is written to
`docs/FINAL_VERIFICATION.md`. Known non-blocking notes from scaffolding
(e.g. npm audit warnings on freshly resolved dependencies) are also recorded
there rather than hidden.

## Later phases

Automated tests (unit/API/frontend) are expected to be introduced from
Phase 2 onward, as behaviour exists to test. This document will be updated
with the test commands then.
