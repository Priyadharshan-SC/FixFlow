# FixFlow — Architecture

FixFlow is a modular MERN issue and incident management platform using React `18.3.1` + Vite `8.4.3` + Tailwind CSS `4.3.5` on the frontend and Express `4.22.3` + Mongoose `9.13.6` + MongoDB Atlas (`mongodb` `7.9.1`) on the backend.

---

## 1. System Architecture

```mermaid
flowchart LR
  Browser["Browser SPA (React 18 + React Router 7 + Context)"] -->|"Axios Bearer JWT + JSON"| App["Express App (backend/src/app.js)"]
  App --> MW1["Helmet + Strict CORS (CLIENT_URL) + Morgan + JSON (1MB)"]
  MW1 --> Health["/api/health (rate-limit exempt)"]
  MW1 --> RL["/api Rate Limiter (100 req / 15m per IP)"]
  RL --> Routers["Auth, Issue, User, Comment, Activity, Dashboard Routers"]
  Routers --> AuthZ["authenticate (HS256 JWT + Live User) -> authorize -> Zod validate"]
  AuthZ --> Controllers["Controllers (req/res + ApiResponse)"]
  Controllers --> Services["Services (Business Rules, Atomic Updates, runInTransaction)"]
  Services --> Models["Mongoose Models (User, Issue, Comment, ActivityLog)"]
  Models --> Atlas[("MongoDB Atlas 3-Node Replica Set")]
```

---

## 2. Repository Architecture

```text
FixFlow/
├── backend/src/
│   ├── config/         database.js (Mongoose lifecycle + redaction), env.js (Zod v4 validation)
│   ├── constants/      issue.constants.js (enums, priority rank, transitions), activity.constants.js
│   ├── controllers/    health, auth, issue, user, comment, activity, dashboard
│   ├── middleware/     authenticate, authorize, validate, rateLimiter, notFound, errorHandler
│   ├── models/         User, Issue, Comment, ActivityLog
│   ├── routes/         DI-friendly Express routers for unit & integration tests
│   ├── services/       Business logic, atomic conditional queries & transactional orchestration
│   ├── utils/          ApiError, ApiResponse, asyncHandler, gracefulShutdown, issueId, jwt, password, regex, transaction
│   ├── validators/     Strict Zod schemas (.strict()) for body, params, and query inputs
│   ├── app.js          Side-effect-free Express factory (createApp)
│   └── index.js        DB connect, HTTP startup (startServer), SIGINT/SIGTERM shutdown
└── frontend/src/
    ├── api/            Axios client (client.js) + domain modules (auth, issues, comments, activity, dashboard, users)
    ├── components/     ui/, layout/, auth/, dashboard/, issues/, comments/, activity/
    ├── constants/      Status, priority, sort, pagination & activity constants
    ├── context/        AuthContext, ThemeContext, ToastContext
    ├── hooks/          useAuth, useDebounce, useDeveloperDirectory, useDialogFocus, useTheme
    ├── pages/          Login, Register, Dashboard (lazy), All Issues, My Issues, Create, Detail, Edit, Activity, Profile, NotFound
    ├── routes/         AppRoutes, ProtectedRoute, PublicRoute
    ├── styles/         globals.css (Tailwind v4 CSS variables for dark-first & light themes)
    └── utils/          permissions.js, formatters.js, errors.js (Retry-After), validation.js
```

---

## 3. Express Request Lifecycle

Middleware registration order in [`backend/src/app.js`](../backend/src/app.js):

```mermaid
flowchart TD
  Req["Incoming HTTP Request"] --> H["helmet() Security Headers"]
  H --> C["cors(CLIENT_URL allowlist + exposed Retry-After)"]
  C --> M["morgan('dev') (development only)"]
  M --> J["express.json({ limit: '1mb' })"]
  J --> Root["GET / (startup check) & /api/health (rate-limit exempt)"]
  Root --> Lim["/api General Rate Limiter (100/15m)"]
  Lim --> Routes["Route Pipeline: authLimiter? -> authenticate -> authorize -> validate -> asyncHandler(controller)"]
  Routes --> Err{"Matched or Error?"}
  Err -->|"Unmatched"| NF["notFound -> 404 ApiError"]
  Err -->|"Error thrown"| EH["createErrorHandler (Zod 400, SyntaxError 400, ApiError, 11000->409, Safe Prod 500)"]
  NF --> EH
```

---

## 4. Authentication & Authorization Flow

```mermaid
sequenceDiagram
  actor U as "User (Browser)"
  participant F as "Frontend (AuthContext + Axios)"
  participant A as "Express (/api/auth + authenticate)"
  participant DB as "MongoDB Users Collection"

  U->>F: "Submit Login or Register form"
  F->>A: "POST /api/auth/login or /register"
  A->>DB: "Find user (+password) or create developer (bcryptjs 12 rounds)"
  DB-->>A: "User record"
  A-->>F: "200/201 { user, token (HS256, 1h, iss/aud) }"
  F->>F: "Store token in sessionStorage (fixflow_access_token)"

  U->>F: "Navigate to protected route / refresh page"
  F->>A: "GET /api/auth/me (Authorization: Bearer token)"
  A->>A: "Verify HS256 JWT (iss: fixflow-api, aud: fixflow-client)"
  A->>DB: "Re-fetch user by sub (exclude password)"
  DB-->>A: "Live DB user + current role"
  A-->>F: "200 { user } (401 clears token; 429 triggers Retry-After cooldown UI)"
```

- **Auth vs. AuthZ:** `authenticate` (`middleware/authenticate.js`) validates JWT integrity and loads fresh DB state into `req.user`; `authorize(...roles)` (`middleware/authorize.js`) checks role membership (`403`); resource-level checks in `issue.service.js` enforce reporter/assignee ownership.
- **Browser Storage Boundary:** Tokens live in tab-scoped `sessionStorage`. Logout removes client state immediately without server-side revocation prior to `1h` token expiry. Render-time plain JSX escaping prevents same-origin script injection.

---

## 5. Issue Workflow State Machine

```mermaid
stateDiagram-v2
  [*] --> open : "Create Issue (unassigned)"
  open --> in_progress : "Admin or assigned dev (requires non-null assignee)"
  in_progress --> resolved : "Admin or assigned dev (sets resolvedAt)"
  resolved --> open : "Admin only reopen (clears resolvedAt, keeps assignee)"
```

- **Priority edits:** Allowed on creation for any user; restricted to **Administrators** after creation.
- **Unassignment (`assigneeId: null`):** Allowed only while status is `open` (`409` if `in_progress` or `resolved`).

---

## 6. Database Schema Relationships & Indexing

```mermaid
erDiagram
  USER {
    ObjectId _id PK
    string name
    string email UK
    string password "select:false bcrypt hash"
    string role "admin | developer"
  }
  ISSUE {
    ObjectId _id PK
    string issueId UK "FF-XXXXXXXX immutable"
    string title
    string description
    string status "open | in_progress | resolved"
    string priority "low | medium | high | critical"
    ObjectId reporter FK
    ObjectId assignee FK
    number commentRevision "select:false lock counter"
    date resolvedAt
  }
  COMMENT {
    ObjectId _id PK
    ObjectId issue FK
    ObjectId author FK
    string content
  }
  ACTIVITY_LOG {
    ObjectId _id PK
    ObjectId issue FK
    string issueId "Snapshot FF-XXXXXXXX"
    ObjectId actor FK
    string action "10 lifecycle actions"
    array changes "previousValue / newValue"
    ObjectId comment FK
  }

  USER ||--o{ ISSUE : "reports / assigned"
  USER ||--o{ COMMENT : "authors"
  USER ||--o{ ACTIVITY_LOG : "performs"
  ISSUE ||--o{ COMMENT : "has"
  ISSUE ||--o{ ACTIVITY_LOG : "audits"
  COMMENT ||--o| ACTIVITY_LOG : "links"
```

- **Normalized References:** `Issue`, `Comment`, and `ActivityLog` store `ObjectId` refs and select sanitized fields (`id`, `name`, `role`) on population—never embedding full user documents or password hashes.
- **Non-Redundant Indexes:**
  - `User`: unique `{ email: 1 }`.
  - `Issue`: unique `{ issueId: 1 }`, `{ status: 1, createdAt: -1 }`, `{ priority: 1, createdAt: -1 }`, `{ assignee: 1, status: 1 }`, `{ reporter: 1, createdAt: -1 }`, `{ createdAt: -1 }`.
  - `Comment`: `{ issue: 1, createdAt: -1, _id: -1 }`.
  - `ActivityLog`: `{ issue: 1, createdAt: -1, _id: -1 }` and `{ createdAt: -1, _id: -1 }` (append-only `updatedAt: false`).
- **Query Trade-offs:** Secondary indexes trade minimal write overhead for fast filtered lists and paginated timelines. Case-insensitive escaped regex searches (`title`/`description`) serve team-scale data; Atlas Search / text indexes are recommended for massive backlogs.

---

## 7. Multi-Document Transactions & Concurrency Control

### Transactional Consistency (`utils/transaction.js`)

```mermaid
flowchart LR
  Call["Issue / Comment Service Mutation"] --> TX["runInTransaction() -> session.withTransaction()"]
  TX --> W1["Sequential Write 1 (Issue / Comment op with { session })"]
  W1 --> W2["Sequential Write 2 (ActivityLog.create with { session })"]
  W2 --> Commit{"Both Succeed?"}
  Commit -->|"Yes"| Done["Commit & endSession() -> HTTP 200/201"]
  Commit -->|"Any Error / Conflict"| Rollback["Abort & Rollback Entire Transaction -> endSession() -> HTTP 4xx/5xx"]
```

- `runInTransaction()` refuses silent fallback to non-transactional writes if replica-set sessions are unavailable, guaranteeing that no database mutation saves without its `ActivityLog` record.
- Edit (`PATCH /issues/:id`), assign (`/assign`), and transition (`/status`) use atomic `findOneAndUpdate` preconditions so simultaneous requests collide deterministically with HTTP `409 Conflict`.

### Concurrent Comment vs. Deletion Serialization

```mermaid
sequenceDiagram
  participant C as "Developer Request: addComment"
  participant D as "Admin Request: deleteIssue"
  participant DB as "MongoDB Replica Set (Issue Doc)"

  par "Concurrent Execution"
    C->>DB: "Transaction 1: findOneAndUpdate({_id}, {$inc: {commentRevision: 1}}, {timestamps: false})"
    D->>DB: "Transaction 2: findOneAndDelete({_id})"
  end
  Note over DB: "Write-conflict lock on same Issue document serializes transactions"
  D-->>DB: "Deletes Issue + deletes all Comments + writes issue_deleted ActivityLog -> Commit"
  C-->>C: "Retried or reads null Issue -> Aborts -> 404 Issue not found (0 orphaned Comments)"
```

---

## 8. Dashboard Aggregation, Frontend Architecture & Graceful Shutdown

- **Dashboard Aggregation (`dashboard.service.js`):**
  - `GET /api/dashboard/stats` executes one `$group` pipeline computing team totals, `resolutionRate` (`Math.round(resolved / total * 1000) / 10`), priority counts, and `personal` workload strictly from `req.user.id`.
  - `GET /api/dashboard/activity` sorts `{ createdAt: -1, _id: -1 }`, resolves issue titles via `$lookup`, filters visibility **before** `$limit` (developers omit deleted issues; admins see minimal non-linked `issue_deleted` tombstones), and handles deleted actors gracefully.
- **Frontend Layering (`frontend/src/`):**
  - `AuthContext` validates tokens on boot and handles `429` `Retry-After` cooldowns without clearing valid tokens on transient server/network errors.
  - `AppRoutes` guards public/protected views and code-splits Recharts via `React.lazy(() => import('../pages/DashboardPage.jsx'))`.
  - `IssuesExplorer` synchronizes filters/sort/pagination to URL params (`assignedToMe=false` preserved explicitly) and uses `useDeveloperDirectory` pagination for admin filters.
  - Components (`CommentsSection`, `ActivityTimeline`, `DashboardPage`, `IssuesExplorer`) pass `AbortController.signal` to Axios requests to discard superseded reads cleanly; `Modal` traps focus (`useDialogFocus`), closes on `Escape`, and restores focus to the triggering element.
- **Graceful Shutdown (`index.js` & `utils/gracefulShutdown.js`):**
  - Listens once on `SIGINT` and `SIGTERM` (guarded against duplicate signals), stops new HTTP keep-alive connections via `server.close()`, disconnects Mongoose cleanly, enforces a bounded `10s` shutdown timer, and assigns `process.exitCode` without interrupting active libuv handle teardown.
