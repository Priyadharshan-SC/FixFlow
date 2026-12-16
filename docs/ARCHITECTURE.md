# FixFlow — Architecture

Phase 5 completes the FixFlow backend by adding immutable team `Comment` collaboration, append-only `ActivityLog` audit history across all issue mutations, multi-document MongoDB transactions with parent write-conflict serialization, retained deletion audit policy, and aggregation-driven dashboard statistics and recent activity feeds.

## Repository layout

```text
FixFlow/
├── backend/
│   ├── scripts/seedAdmin.js
│   ├── src/
│   │   ├── config/{database.js, env.js}
│   │   ├── constants/{activity.constants.js, issue.constants.js}
│   │   ├── controllers/{activity,auth,comment,dashboard,health,issue,user}.controller.js
│   │   ├── middleware/{authenticate,authorize,errorHandler,notFound,rateLimiter,validate}.js
│   │   ├── models/{ActivityLog,Comment,Issue,User}.js
│   │   ├── routes/{activity,auth,comment,dashboard,health,issue,user}.routes.js
│   │   ├── services/{activity,auth,comment,dashboard,issue,user}.service.js
│   │   ├── utils/{ApiError,ApiResponse,asyncHandler,gracefulShutdown,issueId,jwt,password,regex,transaction}.js
│   │   ├── validators/{activity,auth,comment,dashboard,issue}.validator.js
│   │   ├── app.js
│   │   └── index.js
│   ├── tests/
│   └── package.json
├── frontend/                         React 18 + Vite 8 scaffold (untouched)
├── docs/
├── .env.example
└── .gitignore
```

## Issue Schema, Relationships & Indexing

- **Schema ([`Issue.js`](../backend/src/models/Issue.js)):**
  - `issueId` (`String`, required, `unique: true`, `immutable: true`, `FF-[0-9A-F]{8}`), `title` (`5–150` chars trimmed), `description` (`10–5000` chars trimmed), `status` (`open | in_progress | resolved`, default `open`), `priority` (`low | medium | high | critical`, default `medium`), `reporter` (`ObjectId` ref `User`, required, `immutable: true`), `assignee` (`ObjectId` ref `User`, default `null`), `resolvedAt` (`Date`, default `null`), and Mongoose `timestamps` (`createdAt`, `updatedAt`).
- **User-to-Issue Relationships:**
  - Normalized `ObjectId` references (`reporter` and `assignee` pointing to `User`), never embedded user objects.
  - Populated queries explicitly `.select('name role')` and return `{ id, name, role }` (`formatPublicIssue()`), guaranteeing password hashes are never exposed.
- **Database Indexes & Trade-Offs:**
  - `issueId: 1` (`unique: true`) enforces global identifier uniqueness and supports prefix lookups (`^FF-...`).
  - `{ status: 1, createdAt: -1 }`, `{ priority: 1, createdAt: -1 }`, `{ assignee: 1, status: 1 }`, `{ reporter: 1, createdAt: -1 }`, and `{ createdAt: -1 }` cover the actual filter + sort query shapes without redundant duplicates.
  - *Trade-off:* Secondary indexes consume storage and add minor write overhead per insert/update in exchange for fast filtered reads. Escaped regex substring searches (`title`/`description`) may still perform collection scans at very large scale; MongoDB text indexes or Atlas Search would be considered for larger deployments.
- **Issue ID Generation ([`issueId.js`](../backend/src/utils/issueId.js)):**
  - Uses `crypto.randomBytes(4).toString('hex').toUpperCase()` prefixed with `FF-` (avoiding `count + 1` race conditions, `Math.random`, or extra counter collections) with up to 5 bounded `E11000` collision retries in `issue.service.js`.

## Authorization, Workflow & Concurrency Control

- **Role & Resource-Level Authorization:**
  - All `/api/issues/*` and `/api/users/developers` routes run `authenticate` first (reloading current DB user/role).
  - Admin-only routes (`/assign`, `DELETE /:id`, `GET /api/users/developers`) apply `authorize('admin')`.
  - Resource-level rules inside `issue.service.js`: developers can only edit `title`/`description` of their own `open` issues (cannot change `priority` after creation), and only admins or the currently assigned developer can transition status (`resolved -> open` is admin-only).
- **Status Workflow ([`issue.constants.js`](../backend/src/constants/issue.constants.js)):**
  - State machine allows strictly `open -> in_progress` (requires non-null assignee), `in_progress -> resolved` (sets `resolvedAt`), and `resolved -> open` (admin-only, clears `resolvedAt` while retaining `assignee`).
- **Concurrency Safety:**
  - `updateIssue`, `assignIssue`, and `updateIssueStatus` execute atomic conditional updates (`findOneAndUpdate` with expected `status`, `reporter`, or `assignee` preconditions). If another request mutated the record between read and write, `findOneAndUpdate` returns `null` and the service responds with `404` (deleted) or `409` (concurrent conflict).
- **Search, Filtering, Sorting & Pagination:**
  - Strict Zod query validation (`issue.validator.js`) blocks operator injection (`$ne`, `$regex`), rejects `"false"` interpreted as `true`, rejects conflicting filters (`assignee` + `assignedToMe`, `reporter` + `reportedByMe`), and bounds `limit <= 100` and `(page - 1) * limit <= 10000`.
  - Escapes regex metacharacters (`escapeRegex()`), uses offset pagination (`cursor` pagination noted for massive datasets), and uses an explicit MongoDB `$switch` aggregation pipeline for business-severity priority ranking (`critical: 4 > high: 3 > medium: 2 > low: 1`) with deterministic `_id` secondary tiebreaking.
- **Deletion, Retention, Comments, Activity & Dashboard (Phase 5):**
  - **Schemas & Relationships:**
    - `Comment` (`models/Comment.js`): `issue` (`ObjectId` ref `Issue`, immutable), `author` (`ObjectId` ref `User`, immutable, set from `req.user`), `content` (`1–2000` chars trimmed plain text), timestamps, index `{ issue: 1, createdAt: -1, _id: -1 }`. Stored in its own collection rather than an unbounded embedded array on `Issue`; immutable after creation (both admins and developers can add/read comments across `open`, `in_progress`, and `resolved` issues).
    - `ActivityLog` (`models/ActivityLog.js`): append-only (`timestamps: { createdAt: true, updatedAt: false }`), `issue` (`ObjectId` ref `Issue`), `issueId` snapshot (`FF-XXXXXXXX`), `actor` (`ObjectId` ref `User`), `action` (`10` controlled values in `activity.constants.js`), `changes` (`[{ field, previousValue, newValue }]`), `comment` (optional ref `Comment`), indexes `{ issue: 1, createdAt: -1, _id: -1 }` and `{ createdAt: -1, _id: -1 }`. No public activity mutation endpoints exist, and historical events are only recorded after Phase 5 enablement (never fabricated for pre-existing issues).
  - **Multi-Document Transactions (`utils/transaction.js`):**
    - `runInTransaction()` runs inside `session.withTransaction()` with `finally { await session.endSession(); }` and never falls back silently to non-transactional writes. Every database mutation and matching `ActivityLog` write in `issue.service.js` and `comment.service.js` shares the same `session` sequentially (no `Promise.all` inside transactions, no premature HTTP responses, no duplicate commits on retries).
  - **Concurrency Protection (`commentRevision`):**
    - `addComment` increments hidden `Issue.commentRevision` via `findOneAndUpdate({ _id }, { $inc: { commentRevision: 1 } }, { session, timestamps: false })` while `deleteIssue` runs `findOneAndDelete({ _id }, { session })`. Contending on the same `Issue` document forces MongoDB replica-set write-conflict serialization so concurrent comment creation vs issue deletion can never produce orphaned active `Comment` records.
  - **Deletion & Retention Policy:**
    - Hard deletion (`DELETE /api/issues/:id`) deletes the `Issue` and all belonging `Comment`s, retains historical `ActivityLog`s, and appends a minimal `issue_deleted` record (`changes: []`) inside one transaction. `GET /api/issues/:id/activity` returns `404` for deleted issues; `GET /api/dashboard/activity` hides deleted-issue events completely from developers and exposes only minimal `issue_deleted` events (`issueTitle: null`, `changes: []`) to admins (never old descriptions or comment bodies). This provides application-level audit history rather than tamper-proof compliance logging.
  - **Dashboard Aggregation (`services/dashboard.service.js`):**
    - `GET /api/dashboard/stats` runs one `$group` aggregation over live `Issue` docs calculating team overview (`totalIssues`, `openIssues`, `inProgressIssues`, `resolvedIssues`, `unassignedIssues`, and `resolutionRate` rounded to 1 decimal place—representing the current ratio of resolved issues rather than time-window throughput), `priorityDistribution`, and `personal` counts strictly from `req.user`.
    - `GET /api/dashboard/activity` sorts `{ createdAt: -1, _id: -1 }`, `$lookup`s live issue titles, filters role visibility **before** `$limit` (`default 10`, `max 50`), lookups sanitized actor summaries without N+1 queries, and handles deleted actor accounts gracefully.
  - **Security Note for Phase 6 Frontend:** Comment content, issue titles, and descriptions are stored as trimmed plain text; the React UI must escape/render text safely and must not inject raw HTML (`dangerouslySetInnerHTML`) because input validation alone does not prevent DOM XSS.

## Middleware Order (`app.js`)

`helmet()` → `cors(CLIENT_URL)` → dev `morgan('dev')` → `express.json({ limit: '1mb' })` → `GET /` (`phase: 5`) → `/api/health` (rate-limit exempt) → `/api` general rate limiter → `/api/auth` → `/api/issues` (issues + `/:id/comments` + `/:id/activity`) → `/api/users` → `/api/dashboard` → `notFound` (`404`) → `errorHandler`.
