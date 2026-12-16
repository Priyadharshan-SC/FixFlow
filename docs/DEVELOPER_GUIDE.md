# FixFlow — Developer Study & Interview Guide

A practical preparation guide covering FixFlow's architecture, engineering trade-offs, core source files, and likely technical assessment interview questions. Each topic pairs a **Simple Explanation** with its **Technical Implementation** in this repository.

---

## Part 1: Five Most Important Source Files to Study First

1. **[`backend/src/app.js`](../backend/src/app.js)** — Shows the exact middleware order (`helmet`, strict `cors` with `Retry-After` exposure, `morgan`, `1mb` JSON limit, `/api/health` exempt before `/api` rate limiter, route mounting, `404` `notFound`, `errorHandler`) and why decoupling `createApp()` from `startServer()` ([`index.js`](../backend/src/index.js)) makes automated HTTP testing fast and side-effect-free.
2. **[`backend/src/services/issue.service.js`](../backend/src/services/issue.service.js)** — The heart of business rules: resource-level permissions, atomic `findOneAndUpdate` conditional updates (`409` concurrency guards), escaped regex search, `$switch` priority ranking, multi-document `runInTransaction` orchestration, and deletion retention.
3. **[`backend/src/utils/transaction.js`](../backend/src/utils/transaction.js)** — Implements `runInTransaction()` using Mongoose/MongoDB `session.withTransaction()`, guarantees `finally { await session.endSession(); }`, refuses silent fallback to non-transactional writes, and explains how sequential session operations prevent inconsistent partial updates.
4. **[`backend/src/middleware/authenticate.js`](../backend/src/middleware/authenticate.js)** — Demonstrates why verifying an `HS256` JWT (`iss: "fixflow-api"`, `aud: "fixflow-client"`) is followed by a live `Users` lookup (`sub`), ensuring role changes or deleted accounts take effect immediately rather than trusting stale token claims.
5. **[`frontend/src/context/AuthContext.jsx`](../frontend/src/context/AuthContext.jsx)** & **[`frontend/src/components/issues/IssuesExplorer.jsx`](../frontend/src/components/issues/IssuesExplorer.jsx)** — Show how the React client manages `sessionStorage` tokens across reloads, exposes `Retry-After` cooldown recovery on HTTP `429`, syncs filters/boolean flags to URL params, debounces searches (`300ms`), and cancels stale reads with `AbortController`.

---

## Part 2: Core Engineering Concepts (Simple vs. Technical)

1. **Why MERN was selected:**
   - *Simple:* One language (JavaScript) across browser, server, and database interactions keeps development cohesive and fast.
   - *Technical:* Node.js `v24.18.0` + Express `4.22.3` + React `18.3.1` + MongoDB Atlas/Mongoose `9.13.6` enable shared JSON contracts, flexible schema evolution (`User` → `Issue` → `Comment` / `ActivityLog`), and native replica-set multi-document transactions.
2. **React Component Architecture:**
   - *Simple:* Pages wire state and API calls; smaller UI components render reusable cards, inputs, modals, and tables cleanly.
   - *Technical:* `pages/` handle route-level data fetching and `AbortController` lifecycles; `components/ui/` provides accessible primitives (`Button`, `Modal`, `Pagination`, `Skeleton`, `ErrorState`); domain folders (`issues/`, `comments/`, `activity/`, `dashboard/`) isolate feature widgets.
3. **Context API (`AuthContext`, `ThemeContext`, `ToastContext`):**
   - *Simple:* Shared global boxes let any page check who is logged in, switch light/dark mode, or pop a notification without passing props through ten levels.
   - *Technical:* React Context avoids unnecessary external state libraries (Redux/Zustand) while centralizing `fixflow_access_token` restoration (`/api/auth/me`), Axios `401` listener registration, theme persistence in `localStorage`, and accessible toast queues.
4. **React Router (`react-router-dom` `7.18.7`):**
   - *Simple:* Maps URLs like `/issues/123` or `/dashboard` to screen components instantly without reloading the entire page.
   - *Technical:* `AppRoutes` composes `ProtectedRoute`, `PublicRoute`, sanitized internal redirects (`from` state checked to block external URLs), and `React.lazy(() => import('../pages/DashboardPage.jsx'))` to split Recharts (`439.41 kB`) out of the initial entry bundle (`349.35 kB`).
5. **Axios Interceptors (`frontend/src/api/client.js`):**
   - *Simple:* Automatic request/response hooks add your login pass to outgoing requests and catch expired passes coming back.
   - *Technical:* The request interceptor injects `Authorization: Bearer <token>` from `sessionStorage`; the response interceptor inspects `401` errors outside `/auth/login` and `/auth/register` (unless `skipUnauthorizedHandler` is set) and delegates session clearing cleanly.
6. **JWT (`jsonwebtoken` `9.0.3`):**
   - *Simple:* A digitally signed tamper-evident pass issued at login so the server recognizes you on every request.
   - *Technical:* `HS256` tokens signed with a `>= 32`-byte secret carry `sub` (User ID), `iss: "fixflow-api"`, `aud: "fixflow-client"`, `iat`, and `exp` (`JWT_EXPIRES_IN=1h`), verified with explicit algorithm/issuer/audience constraints.
7. **Password Hashing (`bcryptjs` `2.4.3`):**
   - *Simple:* Scrambles passwords irreversibly before saving so even a database dump doesn't reveal plain passwords.
   - *Technical:* Asynchronous `bcryptjs` with `12` salt rounds, no silent trimming, minimum `8` characters, and strict `<= 72` UTF-8 byte validation respecting bcrypt's truncation boundary, plus dummy comparison on unknown login emails.
8. **Authentication vs. Authorization:**
   - *Simple:* Authentication asks *"Who are you?"*; authorization asks *"Are you allowed to do this?"*
   - *Technical:* `authenticate` verifies the JWT and attaches `req.user` (`401` if invalid/missing); `authorize` and service checks verify role and resource rules (`403` if disallowed).
9. **Role-Based Access Control (RBAC):**
   - *Simple:* Admins triage, assign, change priority, reopen, and delete; developers create bugs, fix assigned work, and comment.
   - *Technical:* `authorize('admin')` middleware guards `/assign`, `DELETE /issues/:id`, and `GET /users/developers`; public `/api/auth/register` always sets `role: 'developer'`, and admin provisioning happens exclusively via `backend/scripts/seedAdmin.js`.
10. **Resource-Level Authorization:**
    - *Simple:* Even a developer can't edit another teammate's issue or move someone else's assigned ticket forward.
    - *Technical:* `issue.service.js` compares `actor.id` against `issue.reporter` (for `open` edits) or `issue.assignee` (for transitions), using `extractEntityId()` safely on both raw `ObjectId`s and populated subdocuments.
11. **Express Middleware:**
    - *Simple:* A conveyor belt of small security, parsing, and validation steps every API request passes through before reaching business logic.
    - *Technical:* Registered strictly in `app.js` order: `helmet` → `cors` → `morgan` → `express.json({ limit: '1mb' })` → `health` → `rateLimiter` → routers → `notFound` → `createErrorHandler`.
12. **Controller / Service Separation:**
    - *Simple:* Controllers translate HTTP (`req`, `res`); services enforce FixFlow's rules and database work.
    - *Technical:* Decoupling HTTP formatting (`ApiResponse`) from domain services allows injecting mocked Mongoose models in fast `node:test` suites and reusing business logic cleanly (e.g., `seedAdmin.js` calling `authService`).
13. **Mongoose Schemas:**
    - *Simple:* Blueprints defining valid fields, defaults, types, and rules before data enters MongoDB.
    - *Technical:* Four models (`User`, `Issue`, `Comment`, `ActivityLog`) enforce trim, length bounds, enums, `immutable` paths (`issueId`, `reporter`), hidden fields (`password`, `commentRevision` via `select: false` and serialization transforms), and normalized `ObjectId` refs.
14. **MongoDB Indexes:**
    - *Simple:* Like a book index—lets MongoDB find matching status, priority, or comments fast without reading every page.
    - *Technical:* Unique indexes on `User.email` and `Issue.issueId`, plus compound indexes (`{ status: 1, createdAt: -1 }`, `{ issue: 1, createdAt: -1, _id: -1 }`, etc.) trading small write/storage overhead for indexed filter + sort queries.
15. **Multi-Document Transactions (`runInTransaction`):**
    - *Simple:* Bundles multiple database writes into an all-or-nothing envelope so history never gets out of sync with issues or comments.
    - *Technical:* `session.withTransaction()` commits `Issue`/`Comment` mutations together with `ActivityLog` writes sequentially on the same replica-set `ClientSession`, rolling back completely on any failure.
16. **Atomic Conditional Updates:**
    - *Simple:* Checks the issue's expected state *inside* the same database update step so nobody overwrites stale assumptions.
    - *Technical:* `findOneAndUpdate({ _id, status: expectedStatus }, ...)` prevents check-then-act races and emits deterministic `409 Conflict` errors when concurrent requests collide.
17. **Concurrency Conflicts (`commentRevision`):**
    - *Simple:* Gives each comment a tiny invisible handshake with the parent issue so a comment can't sneak into an issue being deleted at the exact same millisecond.
    - *Technical:* `addComment` runs `findOneAndUpdate({ _id }, { $inc: { commentRevision: 1 } }, { session, timestamps: false })` while `deleteIssue` runs `findOneAndDelete({ _id }, { session })`, letting WiredTiger document-level locks serialize contending transactions cleanly.
18. **Activity History & Retention:**
    - *Simple:* Records who changed what and when (`10` event types); deleting an issue wipes its comments and keeps a safe deletion tombstone only for admins.
    - *Technical:* Append-only `ActivityLog` (`updatedAt: false`), validated changes array per action type in `activity.service.js`, `404` on `/issues/:id/activity` after deletion, and pre-`$limit` visibility filtering in `GET /api/dashboard/activity`. *(Application-level audit history, not cryptographic WORM storage.)*
19. **Dashboard Aggregation:**
    - *Simple:* Calculates totals, open/resolved counts, priority bars, and personal workload on the database server in one trip.
    - *Technical:* Single MongoDB `$group` aggregation pipeline computes all counters simultaneously; `resolutionRate = Math.round(resolved / total * 1000) / 10`.
20. **Offset Pagination & Bounds:**
    - *Simple:* Loads 10–20 items at a time instead of thousands at once, protecting memory and UI responsiveness.
    - *Technical:* Strict Zod positive integer parsing (`page >= 1`, `limit <= 100`, `(page - 1) * limit <= 10000`) returns uniform `pagination` metadata (`totalItems`, `totalPages`, `hasNextPage`, `hasPreviousPage`).
21. **Search Escaping (`utils/regex.js`):**
    - *Simple:* Treats user search text like `[test].*` as literal text instead of special regex wildcards.
    - *Technical:* `escapeRegex()` escapes regex metacharacters before building case-insensitive `$regex` filters, avoiding ReDoS patterns and unintended wildcard matches while Zod enforces `MAX_SEARCH_LENGTH = 100`.
22. **Request Cancellation (`AbortController`):**
    - *Simple:* If you quickly type a new filter or submit a comment before an older fetch returns, the browser drops the outdated response.
    - *Technical:* Hooks and pages pass `controller.signal` into Axios calls and call `controller.abort()` in `useEffect` cleanup or revision increments, ignoring `ERR_CANCELED` via `isRequestCanceled()`.
23. **Rate Limiting (`express-rate-limit` `7.5.1`):**
    - *Simple:* Caps repeated API hits from one IP so brute-force login attempts or script loops cannot overwhelm the server.
    - *Technical:* General `/api` (`100/15m`), `/api/auth/register` (`5/15m`), `/api/auth/login` (`10/15m`), `/api/health` exempt; CORS exposes `Retry-After` so the UI displays countdown timers.
24. **CORS (`cors` `2.8.6`):**
    - *Simple:* Tells browsers which exact frontend website origins are permitted to call the FixFlow API.
    - *Technical:* Validates request `Origin` headers against `env.clientUrls` parsed from comma-separated `CLIENT_URL` entries (`403` if disallowed), avoiding wildcards on authenticated endpoints.
25. **Environment Validation (`env.js`):**
    - *Simple:* Refuses to start the backend if a required secret or DB link is missing or still a placeholder.
    - *Technical:* `dotenv` + Zod `.superRefine()` checks `MONGO_URI` scheme/host, `JWT_SECRET >= 32` bytes & entropy, `JWT_EXPIRES_IN` bounds (`60s`–`30d`), and `CLIENT_URL` in production, redacting secret strings from error logs.
26. **Unit Testing (`72` backend + `21` frontend):**
    - *Simple:* Fast automated checks testing individual functions, rules, forms, and API routes in isolation.
    - *Technical:* Backend `node:test` + injected mock repos verify edge cases (`400`/`401`/`403`/`409`/`429`/`500`, Zod schemas, `validateStatusTransition`, rollback orchestration); Vitest + Testing Library verify UI states, permissions, focus traps, and `Retry-After` handling.
27. **Live Integration Testing (`3` Atlas suites):**
    - *Simple:* Automated tests that actually talk to MongoDB Atlas to prove real queries, indexes, and transactions work.
    - *Technical:* `auth.integration.test.js`, `issue.integration.test.js`, and `collaboration.integration.test.js` verify `ping`, real unique/compound indexes, real replica-set rollback Tests A–C, and parallel comment-vs-delete Test D ×3 rounds with strict cleanup.
28. **End-to-End Browser Testing (Chromium + Vitest Preview):**
    - *Simple:* Drives real headless Chrome through login, creating issues, assigning, commenting, and resolving across real servers.
    - *Technical:* Playwright Core scripts verify multi-user browser contexts (`5173` & `4173`), DOM XSS safety, dark/light themes, keyboard traps, `0` console/page errors, `Retry-After` cooldown recovery (`4183`), and zero overflow from `390px` to `1440px`.
29. **Dependency Lockfiles (`package-lock.json` & `npm ci`):**
    - *Simple:* Pins exact package versions so installing FixFlow tomorrow on another laptop gets the exact same working code.
    - *Technical:* Phase 3 (`mongoose`/`kareem`) and Phase 6 (`react-router`) resolved historical stale lockfile metadata via official `npm install` + `npm ci`, verified with `npm ls --all` (`0` mismatches) and `npm audit` (`0` vulnerabilities).
30. **Graceful Shutdown (`gracefulShutdown.js`):**
    - *Simple:* Finishes active requests and closes the database cleanly when stopping the backend (`Ctrl+C`).
    - *Technical:* `SIGINT`/`SIGTERM` handlers call `server.close()`, await `disconnectDatabase()`, enforce a `10s` deadline timer, and exit via `process.exitCode` cleanly so Windows libuv handles do not hit `UV_HANDLE_CLOSING`.
31. **Known Limitations:**
    - *Simple:* Honest awareness of trade-offs you'd improve in a full production rollout.
    - *Technical:* `sessionStorage` JWT lacks HttpOnly cookie isolation and pre-expiry logout revocation; IP rate limiting assumes single/known client IPs; large teams need async searchable developer pickers and Atlas Search + cursor pagination; only Chromium was browser-tested.
32. **Genuine AI Tool Attribution:**
    - *Simple:* Clear record of how Code0, Antigravity, Codex, and your own engineering decisions contributed.
    - *Technical:* Code0 scaffolded Phases 1 & 1.5; Antigravity engineered Phases 2–5, Phase 7 QA, and Phase 8 packaging; Codex executed Phase 6 follow-up optimizations; the developer configured Atlas/secrets, reviewed diffs, and performs final hands-on verification.

---

## Part 3: 30 Likely Interview Questions & Concise Answers

1. **Why did you choose MongoDB + Mongoose for FixFlow?** — Flexible JSON documents map naturally to REST payloads while Mongoose schemas, validation, refs, aggregation pipelines, and Atlas replica-set transactions give relational-grade integrity for issues, comments, and activity logs.
2. **Why store `Comment` and `ActivityLog` in separate collections instead of arrays inside `Issue`?** — Avoids hitting MongoDB's 16 MB document size limit, allows independent indexed pagination (`{ issue: 1, createdAt: -1, _id: -1 }`), and cleanly deletes comments while retaining activity logs on issue deletion.
3. **Why wrap writes in `runInTransaction()` without falling back on failure?** — Silent fallback would allow an issue edit or comment to persist without its `ActivityLog` record, breaking audit consistency; rejecting cleanly keeps data reliable.
4. **How do you prevent an orphaned comment if an admin deletes the issue at the exact same instant?** — `addComment` increments hidden `Issue.commentRevision` with `findOneAndUpdate` inside the transaction while `deleteIssue` deletes via `findOneAndDelete`; MongoDB serializes both on the same document lock so one aborts cleanly.
5. **Why does `addComment` use `{ timestamps: false }` when bumping `commentRevision`?** — Adding a comment shouldn't artificially rewrite the parent issue's `updatedAt` timestamp used when sorting recently updated issues.
6. **Why separate `backend/src/app.js` from `backend/src/index.js`?** — Importing `createApp()` lets tests test Express middleware, routes, and error handling in memory without opening network sockets or connecting to MongoDB.
7. **Why re-query MongoDB inside `authenticate` instead of trusting roles inside the JWT payload?** — A user's role might change or their account might be deleted before their 1-hour JWT expires; querying DB guarantees immediate enforcement.
8. **How do you prevent mass assignment when registering users or creating/editing issues?** — Every Zod schema uses `.strict()`, explicitly rejecting extra fields like `role`, `reporter`, `issueId`, `status`, or `resolvedAt` with HTTP `400`.
9. **How is priority sorting implemented (`Low < Medium < High < Critical`)?** — Alphabetical sorting puts `'critical'` before `'high'` incorrectly (`c` vs `h`), so `issue.service.js` runs an aggregation `$switch` computing rank `4..1` with deterministic `_id` tiebreaking.
10. **What happens if a user searches for `[test].*` in `/api/issues`?** — `escapeRegex()` escapes regex metacharacters first so MongoDB matches the literal characters cleanly instead of throwing invalid-regex errors or exposing ReDoS.
11. **Why normalize `assignedToMe=false` explicitly on the frontend and backend?** — Without explicit parsing, JavaScript `"false"` is truthy and `Boolean("false") === true`. `strictOptionalBoolean` only accepts boolean `'true'`/`'false'`, rejecting `'1'`/`'yes'` with `400`.
12. **How did you fix duplicate login timing discrepancies?** — For unknown emails, `auth.service.js` compares the candidate password against a constant pre-computed dummy bcrypt hash and returns the exact same `"Invalid email or password"` `401` message.
13. **Why enforce a 72-byte password cap rather than 72 characters?** — `bcryptjs` silently ignores bytes beyond 72 UTF-8 bytes; multi-byte emojis/accents would silently collide if character count alone were checked (`Buffer.byteLength(val, 'utf8') <= 72`).
14. **Why generate `FF-XXXXXXXX` with `crypto.randomBytes(4)` instead of `countDocuments() + 1`?** — `count + 1` races under concurrent inserts and reuses numbers after deletions; 32-bit hex randomness + unique index + 5 collision retries avoids race conditions without extra counter collections.
15. **What is the difference between `401`, `403`, and `409` in FixFlow?** — `401`: invalid/missing login or JWT; `403`: valid user lacking permission (e.g., developer reopening resolved issue); `409`: valid permission but invalid state/race (e.g., starting unassigned issue or concurrent edit conflict).
16. **How does atomic conditional updating prevent concurrent workflow bugs?** — `findOneAndUpdate` filters on `{ _id, status: current.status, assignee: ... }`; if another request altered the row first, `findOneAndUpdate` returns `null`, throwing `409 Conflict`.
17. **What happens to `Comments` and `ActivityLogs` when an admin deletes an issue?** — In one transaction, `Issue` and its `Comment` docs are deleted, prior `ActivityLog` docs stay in DB, and one `issue_deleted` tombstone (`changes: []`) is appended. Developers don't see deleted tombstones; admins see unlinked tombstones only on dashboard feed.
18. **Why does `GET /api/health` mount before `/api`'s rate limiter?** — So readiness probes and uptime checks (`200` healthy / `503` DB down) aren't accidentally throttled during traffic spikes.
19. **Why is `readyState === 1` on `/api/health` only a connection-state check?** — It reflects Mongoose's last known socket state immediately with low latency (`4–8ms`), whereas an active DB `ping` command verifies live round-trip execution at the cost of network latency.
20. **How did you solve the Windows `mongodb+srv://` DNS error and `SIGINT` shutdown crash?** — Node's c-ares DNS defaulted SRV lookups on loopback DNS so Atlas switched to the standard `mongodb://` replica-set seedlist URI (`MONGO_URI` in `.env`, TLS preserved); shutdown replaced abrupt `process.exit(0)` inside `server.close()` callbacks with `process.exitCode = 0` so libuv finishes closing socket handles cleanly.
21. **How does the frontend prevent stale UI state when typing fast or navigating quickly?** — Debouncing (`300ms` in `IssuesExplorer`) plus `AbortController` signals passed to Axios, ignoring `ERR_CANCELED` errors cleanly so stale responses never overwrite newer ones.
22. **How does `AuthContext` handle HTTP `429` during session reload without logging the user out?** — It exposes `Retry-After` via CORS, keeps the stored token on `429`/network errors (only clearing on `401`), displays an inline countdown banner, disables Retry until cooldown finishes, and provides a manual Logout option.
23. **How does FixFlow stop Stored XSS if someone enters `<script>` or `<img onerror>` in comments?** — Backend trims strings as plain data and React JSX escapes text children naturally (`dangerouslySetInnerHTML` is never used anywhere in the UI).
24. **Why split `DashboardPage` with `React.lazy`?** — Recharts (`439.41 kB`) is heavy and unnecessary on login/issues screens; lazy loading keeps initial page loads fast (`349.35 kB` main bundle).
25. **Why keep JWT in `sessionStorage` instead of `localStorage`, and what is the trade-off?** — `sessionStorage` limits persistence to the browser tab so closing it drops the token, though any same-origin script can still read it (unlike `HttpOnly` cookies, which aren't used in this stateless Bearer setup).
26. **Why did `frontend` and `backend` both hit stale lockfile issues earlier, and how were they fixed?** — Transitive metadata in manually edited lockfiles drifted from declared manifests (`kareem` in `backend`, `react-router` in `frontend`); regenerating via official `npm install` + verifying with `npm ci` and `npm ls --all` fixed both cleanly.
27. **Why do you need both mocked unit tests and live integration tests?** — Mocked tests (`93` total) validate branch logic and UI interactions fast offline; live integration suites prove real Mongoose schemas, indexes, aggregations, and replica-set transactions actually work against Atlas.
28. **How is the primary database protected during QA testing?** — Live QA runners derive isolated, randomly prefixed test databases verified via an ownership marker document and drop them inside `try / finally`, leaving primary `fixflow` data clean.
29. **Why does `npm --prefix frontend run preview` (`4173`) need `CLIENT_URL` updated vs `5173`?** — FixFlow forbids wildcard (`*`) CORS origins when credentials/headers are involved, so each browser origin (`5173` dev, `4173` preview) must be explicitly allowlisted.
30. **What would you upgrade first if taking FixFlow to multi-team production scale?** — Move JWT to `HttpOnly` cookies with refresh rotation/revocation, switch rate limiting to Redis behind `trust proxy`, upgrade offset pagination and regex search to cursor pagination + Atlas Search, and make the developer directory picker async-searchable on the server.
