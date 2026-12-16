# FixFlow — Testing

## Phase 5 automated test suite (mocked / unit tests — no live DB required)

```powershell
# Syntax check all backend source, script, and test files
Get-ChildItem -Path backend/src, backend/scripts, backend/tests -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }

# Clean reproducible install & full automated test suite (72 tests across 28 suites)
npm --prefix backend ci
npm --prefix backend test

# Verify backend dependency tree and security audit
npm --prefix backend ls --all
npm --prefix backend audit
```

### Automated test files (`npm --prefix backend test`)

- **`tests/env.test.js` (9 tests):** Zod v4 env validation (`PORT`, `NODE_ENV`, `MONGO_URI`, `CLIENT_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `loadEnv`).
- **`tests/app.test.js` (10 tests):** `GET /` (`phase: 5`), `GET /api/health` (`200`/`503`), `404`, `400` malformed JSON, Helmet, CORS, rate limiting, `asyncHandler` & production `500`.
- **`tests/shutdown.test.js` (5 tests):** `createGracefulShutdown`, startup abort, credential masking.
- **`tests/user.test.js` (6 tests):** `User` schema & `bcryptjs` password security.
- **`tests/auth.test.js` (7 tests across 4 suites):** register, login, `/api/auth/me`, JWT checks, DB failure propagation, auth rate limiters.
- **`tests/authorization.test.js` (4 tests across 2 suites):** RBAC `authorize` + `seedAdmin`.
- **`tests/issue.model.test.js` (6 tests):** `Issue` schema, `FF-XXXXXXXX` cryptographic IDs, length/enum validation, `issueId`/`reporter` immutability, index declarations, and password-free serialization.
- **`tests/issue.workflow.test.js` (4 tests):** `validateStatusTransition`, `open -> in_progress -> resolved -> open`, `resolvedAt` lifecycle, concurrent transition conflict (`409`), and assignment rules.
- **`tests/issue.authorization.test.js` (3 tests):** Full permission matrix (`401` unauthenticated, admin vs reporter vs assigned vs unrelated developer across edit, assign, status, delete, and developer directory).
- **`tests/issue.api.test.js` (7 tests across 3 suites):** `POST /api/issues` (defaults, spoofing `400`, `issueId` collision retries), `GET /api/issues` (literal regex search escaping, combined filters, `assignee=unassigned`, `assignedToMe=true/false`, `reportedByMe=true/false`, invalid boolean rejection `400`, conflicting filter `400`, pagination bounds, operator injection `400`, business-priority `$switch` sorting + `_id` tiebreak), `GET /api/issues/:id`, `PATCH /api/issues/:id` (`409` concurrency), `DELETE /api/issues/:id`, and `GET /api/users/developers`.
- **`tests/comment.test.js` (4 tests across 2 suites):** `Comment` schema/index/immutability/length/whitespace checks, `POST/GET /api/issues/:id/comments`, spoofing `400`, resolved-issue commenting, pagination, empty lists, and `404` checks.
- **`tests/activity.test.js` (3 tests across 2 suites):** `ActivityLog` schema/append-only indexes, metadata validation, all 10 lifecycle action types, no-op & failed mutation suppression, per-issue activity timeline (`404` post-delete), and comment/activity retention rules.
- **`tests/dashboard.test.js` (2 tests):** Single-pipeline `$group` stats, zero state, resolution rate rounding, personal stat spoofing rejection (`400`), recent activity visibility filtering before `$limit`, deleted-issue privacy, and missing-actor tolerance.
- **`tests/transaction.test.js` (2 tests):** `runInTransaction` session lifecycle, transient retry idempotency, refusal to fall back when unavailable, and mocked-session rollback verification.

> Note: Mocked session tests verify orchestration logic; real database rollback proofs are executed exclusively in the live Atlas integration suite below.

## Live MongoDB Atlas integration suites

```powershell
# Phase 3 authentication integration suite
npm --prefix backend run test:integration

# Phase 4 issue management integration suite
npm --prefix backend run test:integration:issues

# Phase 5 collaboration, activity, dashboard, real rollback & concurrency suite
npm --prefix backend run test:integration:collaboration
```

All three suites verify `ping: { ok: 1 }`, initialize indexes (`User.init()`, `Issue.init()`, `Comment.init()`, `ActivityLog.init()`), exercise real replica-set multi-document transactions (including real DB rollback Tests A/B/C and concurrent comment vs deletion Test D in `collaboration.integration.test.js`), delete ONLY test-created users, issues, comments, and retained activities inside `try / finally`, close HTTP servers, and disconnect Mongoose cleanly.

## Live server & graceful shutdown verification

Start with `npm --prefix backend start`, probe all live Phase 2–5 endpoints (`GET /`, `/api/health`, `/api/auth/*`, `/api/issues/*`, `/api/users/developers`, `/api/dashboard/*`), clean up temporary users/issues/comments/activities, and confirm `SIGINT` shuts down cleanly (`exit 0`, port `5000` free).

## Frontend baseline status (Phase 1.5 carry-over)

`frontend/` remains untouched: `npm --prefix frontend audit` passes (`exit 0`, `0` vulnerabilities); `npm --prefix frontend ls --all` continues to exit `1` (`ELSPROBLEMS` deferred until before Phase 6).

## Recorded results

Actual executed outputs and exit codes live in [`docs/FINAL_VERIFICATION.md`](FINAL_VERIFICATION.md).
