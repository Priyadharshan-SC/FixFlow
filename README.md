# FixFlow — Developer Issue and Incident Management Platform

FixFlow is a full-stack MERN application that helps development teams report, assign, track, and resolve software issues through structured workflows, role-based permissions, collaborative discussions, and auditable activity history.

---

## Project Overview

- **Problem:** Ad-hoc issue tracking via chat or spreadsheets loses ownership, lets invalid status changes slip through, and leaves teams without reliable visibility into open incidents or resolution history.
- **Intended Users:** Software engineering teams operating with two clear roles: **Administrators** (triage leads / engineering managers) and **Developers** (issue reporters and assignees).
- **Proposed Solution:** A full-stack issue management platform combining an Express + Mongoose REST API, MongoDB multi-document transactions, Zod schema validation, JWT authentication, and a responsive React workspace.
- **Value:** Enforces role and resource-level rules server-side, maintains atomic consistency between issue updates/comments and activity logs, and surfaces actionable team and personal telemetry on a clean dashboard.

---

## Key Features

- **Secure Registration & Login:** Public developer self-registration and login backed by `bcryptjs` (`12` rounds, `8`–`72` UTF-8 byte checks) and signed `HS256` JWTs.
- **Administrator & Developer Roles:** Server-enforced RBAC separating admin triage capabilities from developer execution, plus secure CLI admin seeding (`npm --prefix backend run seed:admin`).
- **Issue Creation & Management:** Cryptographically random human-readable IDs (`FF-XXXXXXXX`), priority levels (`Low`, `Medium`, `High`, `Critical`), and ownership-aware editing.
- **Developer Assignment:** Admins can search, assign, reassign, or clear assignees (`open` issues only for unassignment) using a live developer directory.
- **Controlled Status Transitions:** Validated state machine (`Open → In Progress → Resolved`, with admin-only `Resolved → Open` reopening).
- **Search, Filtering & Sorting:** Literal escaped search (`issueId`, title, description), multi-filter status/priority/assignee/reporter queries, explicit boolean `assignedToMe`/`reportedByMe`, and business-severity priority sorting.
- **Server-Side Pagination:** Standardized pagination metadata (`page`, `limit`, `totalItems`, `totalPages`, `hasNextPage`, `hasPreviousPage`) across issues, comments, timelines, and developer lookups.
- **Comments:** Immutable team discussion threads across `open`, `in_progress`, and `resolved` issues rendered safely as plain text.
- **Activity Timeline:** Application-level audit feed tracking 10 controlled lifecycle events with expandable field diffs (`title`/`description`), actor details, and timestamps.
- **Dashboard Statistics:** Single-pipeline MongoDB `$group` aggregation displaying team overview counts, resolution rate, status donut chart, priority breakdown bar chart, personal workload, and role-filtered recent activity.
- **Responsive Design:** Desktop collapsible sidebar, mobile navigation drawer (`390px`–`1440px`), keyboard-trapped modals (`Escape` / `Shift+Tab`), and overflow-free layouts.
- **Dark & Light Themes:** Linear-inspired dark workspace by default with persistent light theme switching.

---

## Engineering Highlights

- **Modular Frontend & Backend Architecture:** Pure Express factory (`createApp`) decoupled from database/HTTP startup (`startServer`); React SPA layered across API modules, Context providers, hooks, reusable UI primitives, and lazy-loaded dashboard charts (`React.lazy`).
- **Strict Input Validation:** Centralized Zod v4 environment validation (`env.js`) and strict `.strict()` request validators rejecting mass assignment, unexpected query fields, NoSQL operators, invalid booleans (`"false"` never coerced to `true`), and out-of-range offsets.
- **Resource-Level Authorization:** Every protected request re-fetches the database user so role revocations apply immediately, while service queries restrict edits/transitions by ownership and assignment.
- **MongoDB Multi-Document Transactions (`runInTransaction`):** All mutations and related `ActivityLog` writes run sequentially inside `session.withTransaction()` without falling back to non-transactional writes.
- **Transaction Rollback Verification:** Verified both through mocked session unit tests and live MongoDB Atlas rollback integration tests (Tests A, B, and C).
- **Concurrent Comment / Deletion Protection:** `addComment` increments hidden `Issue.commentRevision` inside its transaction while `deleteIssue` deletes via `findOneAndDelete` inside its transaction, forcing replica-set write-conflict serialization so concurrent comments and deletions cannot leave orphaned active comments.
- **Atomic Conditional Updates:** Edit, assign, and status updates execute conditional `findOneAndUpdate` preconditions returning HTTP `409 Conflict` when state shifts mid-flight.
- **Application-Level Activity History:** Append-only `ActivityLog` model captures 10 lifecycle events and retains minimal `issue_deleted` tombstones (hidden from developers, unlinked for admins). *(Note: this provides application-level audit traceability rather than immutable cryptographic or external compliance logging.)*
- **Single-Pipeline Dashboard Aggregation:** Computes team overview, priority distribution, and user-scoped counts in one MongoDB `$group` pass.
- **Request Cancellation:** `AbortController` hooks in issue explorer, issue detail, comments, activity timeline, developer directory, and dashboard discard superseded responses cleanly on navigation or rapid refreshes.
- **Dependency Reproducibility:** Clean `npm ci`, valid `npm ls --all` trees, and `0` audit vulnerabilities verified across both `backend/` and `frontend/`.
- **Automated & Live Integration Testing:** `93` automated unit/API/UI tests (`72` backend + `21` frontend) paired with `3` live MongoDB Atlas integration suites and live headless Chromium E2E checks.

---

## Screenshots

Selected views captured in dark, light, and mobile layouts (`docs/screenshots/`):

| Dashboard (Dark Theme) | All Issues & Filtering |
| --- | --- |
| ![FixFlow Dashboard](docs/screenshots/02-dashboard.png) | ![All Issues List](docs/screenshots/03-issues.png) |

| Create Issue Form | Admin Assignment & Workflow |
| --- | --- |
| ![Create Issue](docs/screenshots/06-create.png) | ![Admin Assignment](docs/screenshots/04-detail.png) |

| Comments & Activity Timeline | Dashboard (Light Theme) |
| --- | --- |
| ![Discussion & Activity](docs/screenshots/05-comments.png) | ![Light Theme Dashboard](docs/screenshots/07-light.png) |

| Mobile Responsive Dashboard (`390px`) | Full Gallery |
| --- | --- |
| ![Mobile Layout](docs/screenshots/08-mobile.png) | Browse all **23** sanitized verification screenshots inside [`docs/screenshots/`](docs/screenshots/). |

---

## Technology Stack

| Layer | Technologies & Installed Versions |
| --- | --- |
| **Frontend** | React `18.3.1`, React DOM `18.3.1`, Vite `8.4.3`, `@vitejs/plugin-react` `5.2.0`, React Router DOM `7.18.7`, Tailwind CSS `4.3.5` (`@tailwindcss/vite`), Axios `1.22.0`, Lucide React `0.400.0`, Recharts `3.11.3` |
| **Backend** | Node.js `v24.18.0`, Express `4.22.3` (ES modules), Morgan `1.12.1`, Helmet `8.3.1`, CORS `2.8.6`, Express Rate Limit `7.5.1`, dotenv `16.6.1` |
| **Database** | MongoDB Atlas (3-node replica set), Mongoose `9.13.6` (`mongodb` driver `7.9.1`, `kareem` `3.4.1`) |
| **Authentication** | `jsonwebtoken` `9.0.3` (`HS256`), `bcryptjs` `2.4.3` (`12` salt rounds) |
| **Validation** | Zod `4.6.7` (`backend/src/config/env.js` & `backend/src/validators/*`) + client validation in `frontend/src/utils/validation.js` |
| **Testing & Lint** | Native Node.js test runner (`node:test`), Vitest `5.1.2`, Testing Library (`@testing-library/react` `16.3.3`), ESLint `9.39.5`, Playwright Core + Chromium (QA automation) |

---

## Architecture

### System Request Flow

```mermaid
flowchart LR
  U["Browser (React 18 + Vite)"] -->|"Bearer JWT + JSON via Axios"| E["Express App (app.js)"]
  E -->|"Helmet, CORS, Morgan, JSON 1MB"| RL["/api Rate Limiter (100/15m; /api/health exempt)"]
  RL --> R["Express Routers"]
  R --> MW["Authenticate (JWT + Live DB User) -> Authorize -> Zod Validate"]
  MW --> C["Controllers"]
  C --> S["Services (Atomic Preconditions + runInTransaction)"]
  S --> M["Mongoose Models"]
  M --> DB[("MongoDB Atlas Replica Set")]
```

### Transactional Data Model

```mermaid
erDiagram
  USER ||--o{ ISSUE : "reports / assigned"
  USER ||--o{ COMMENT : "authors"
  USER ||--o{ ACTIVITY_LOG : "performs"
  ISSUE ||--o{ COMMENT : "receives (commentRevision lock)"
  ISSUE ||--o{ ACTIVITY_LOG : "records (retained tombstone on delete)"
  COMMENT ||--o| ACTIVITY_LOG : "referenced by comment_added"
```

Every `Issue` or `Comment` write shares a MongoDB `ClientSession` (`runInTransaction`) with its `ActivityLog` entry. Deleting an issue removes the `Issue` and all `Comment` documents atomically while preserving audit history with a minimal `issue_deleted` tombstone. Detailed diagrams live in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Project Structure

```text
FixFlow/
├── .code0/tasks/                  Tracked Code0 phase task records
├── backend/
│   ├── scripts/seedAdmin.js       Secure interactive/env administrator seed CLI
│   ├── src/
│   │   ├── config/                env.js (Zod validation), database.js (Mongoose lifecycle)
│   │   ├── constants/             issue.constants.js, activity.constants.js
│   │   ├── controllers/           health, auth, issue, user, comment, activity, dashboard
│   │   ├── middleware/            authenticate, authorize, validate, rateLimiter, notFound, errorHandler
│   │   ├── models/                User, Issue, Comment, ActivityLog
│   │   ├── routes/                health, auth, issue, user, comment, activity, dashboard
│   │   ├── services/              Business logic, atomic updates & multi-document transactions
│   │   ├── utils/                 ApiError, ApiResponse, asyncHandler, jwt, password, issueId, regex, transaction, gracefulShutdown
│   │   ├── validators/            Strict Zod schemas (auth, issue, comment, activity, dashboard)
│   │   ├── app.js                 Testable Express configuration factory
│   │   └── index.js               DB connect, HTTP startup & SIGINT/SIGTERM shutdown
│   ├── tests/                     14 automated unit/API tests + 3 live Atlas integration suites
│   ├── .env.example
│   ├── package.json
│   └── package-lock.json
├── frontend/
│   ├── src/
│   │   ├── api/                   Axios client + modular API wrappers
│   │   ├── components/            ui/, layout/, auth/, dashboard/, issues/, comments/, activity/
│   │   ├── constants/             Status/priority & activity metadata
│   │   ├── context/               AuthContext, ThemeContext, ToastContext
│   │   ├── hooks/                 useAuth, useDebounce, useDeveloperDirectory, useDialogFocus, useTheme
│   │   ├── pages/                 Login, Register, Dashboard, All Issues, My Issues, Create, Detail, Edit, Activity, Profile, NotFound
│   │   ├── routes/                AppRoutes (React.lazy Dashboard), ProtectedRoute, PublicRoute
│   │   ├── styles/globals.css     Tailwind CSS v4 theme tokens (dark-first + light)
│   │   └── utils/                 permissions, formatters, errors (Retry-After), validation
│   ├── tests/                     7 Vitest + Testing Library test files (21 tests)
│   ├── .env.example
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.js
├── docs/                          Architecture, API, QA Report, Testing, Logs, Demo & Learning Guides
├── .env.example                   Combined environment overview (placeholders only)
└── .gitignore                     Excludes node_modules/, .env*, dist/, gpt/, *.log
```

---

## Getting Started

### Prerequisites

- **Node.js:** `v24.18.0` (satisfies backend `>=18.0.0` and frontend `^20.19.0 || ^22.13.0 || >=23.5.0`)
- **npm:** `11.16.0` (or npm `>=10`)
- **Database:** MongoDB Atlas cluster (recommended) or local replica-set MongoDB deployment (*single-node standalone MongoDB without replica set enabled cannot run multi-document transactions*)
- **Git**

### 1. Clone and Install Dependencies

```powershell
git clone https://github.com/priyadharshan-sc/fixflow.git
cd fixflow

npm --prefix backend ci
npm --prefix frontend ci
```

### 2. Configure Environment Files

Copy the example templates in PowerShell (never commit `.env` files):

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Generate a cryptographically random `JWT_SECRET` locally and paste it **only into `backend/.env`**:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

**`backend/.env` variables:**

```env
PORT=5000
NODE_ENV=development
MONGO_URI=<your-mongodb-connection-string>
JWT_SECRET=<secure-random-secret>
JWT_EXPIRES_IN=1h
CLIENT_URL=http://localhost:5173,http://localhost:4173
```

- `MONGO_URI`: Valid `mongodb://` or `mongodb+srv://` replica-set connection string. In MongoDB Atlas **Security → Network Access**, allowlist your current IP address (or use the standard `mongodb://` seedlist format if `mongodb+srv://` encounters Windows local DNS SRV resolution issues).
- `JWT_SECRET`: Required (`>= 32` bytes, placeholder values rejected).
- `JWT_EXPIRES_IN`: Duration between `60s` and `30d` (default `1h`).
- `CLIENT_URL`: Comma-separated explicit origins allowed by CORS (`http://localhost:5173` for dev, `http://localhost:4173` for Vite preview).

**`frontend/.env` variables:**

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

### 3. Seed an Administrator (Optional / Recommended)

Public registration (`POST /api/auth/register` or `/register`) always creates a **Developer** account. Administrators are provisioned solely via the CLI seed script (`backend/scripts/seedAdmin.js`), which prompts interactively with masked password input (or reads temporary `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` environment variables in non-TTY terminals) and rejects CLI password flags:

```powershell
npm --prefix backend run seed:admin
```

*(Note: No hardcoded default administrator password exists in the repository; existing developer accounts cannot be self-promoted.)*

### 4. Start the Application

Open two terminals from the repository root:

**Terminal 1 — Backend API (`http://localhost:5000`):**

```powershell
npm --prefix backend start
```

Expected startup output:
```text
[database] MongoDB connection established
[server] FixFlow backend (Phase 5) listening on port 5000 in development mode
```

Verify health endpoint: `GET http://localhost:5000/api/health` → HTTP `200` (`status: "healthy"`, `database: "connected"`).

**Terminal 2 — Frontend Dev Server (`http://localhost:5173`):**

```powershell
npm --prefix frontend run dev
```

**Production Build & Local Preview (`http://localhost:4173`):**

```powershell
npm --prefix frontend run build
npm --prefix frontend run preview
```

When testing the production preview against the local backend, ensure `http://localhost:4173` is listed in `CLIENT_URL` inside `backend/.env`.

**Common Startup Issues:**
- *Atlas `MongooseServerSelectionError` / TLS Alert 80:* Allowlist your current public IPv4 in MongoDB Atlas Network Access.
- *CORS error from port `4173`:* Add `http://localhost:4173` to `CLIENT_URL` in `backend/.env`.
- *Startup `Environment validation failed`:* Ensure `MONGO_URI` is set and `JWT_SECRET` is a `>= 32`-byte non-placeholder string.

---

## User Roles and Issue Workflow

### Role Permissions Matrix

| Action | Administrator | Developer |
| --- | --- | --- |
| Public self-registration | Not allowed (uses `seed:admin`) | Allowed (`role: developer`) |
| View, create, search, filter, comment | Any issue | Any issue |
| Edit `title` and `description` | Any issue | Own `open` issues only |
| Edit `priority` after creation | Any issue | Not allowed |
| Assign / reassign / clear assignee | Allowed (`clear` while `open` only) | Not allowed |
| Transition `open → in_progress → resolved` | Any assigned issue | Assigned issues only |
| Reopen `resolved → open` | Allowed | Not allowed |
| Delete issue & view deletion tombstones | Allowed | Not allowed |
| Access Developer Directory | Allowed (`/api/users/developers`) | Not allowed (`403`) |

### Issue Lifecycle State Machine

```mermaid
stateDiagram-v2
  [*] --> Open : "Issue created (unassigned)"
  Open --> InProgress : "Assigned developer or Admin starts work"
  InProgress --> Resolved : "Assigned developer or Admin resolves (sets resolvedAt)"
  Resolved --> Open : "Admin only reopens (clears resolvedAt, keeps assignee)"
```

- **Assignment Prerequisite:** Moving an issue from `Open` to `In Progress` requires a non-null developer `assignee` (`409 Conflict` if unassigned).
- **Protected Unassignment:** Clearing an assignee (`assigneeId: null`) is only allowed while status is `Open` (`409` once `In Progress` or `Resolved`).

---

## Testing

| Suite / Verification | Command | Coverage & Latest Result |
| --- | --- | --- |
| **Backend Automated Tests** | `npm --prefix backend test` | **72/72 tests passed across 28 suites** (mocked repositories/sessions) |
| **Frontend Automated Tests** | `npm --prefix frontend test` | **21/21 tests passed across 7 files** (Vitest + Testing Library, mocked APIs) |
| **ESLint & Production Build** | `npm --prefix frontend run lint` & `run build` | Exit `0`, Vite `v8.4.3` bundle clean |
| **Dependency Reproducibility** | `npm --prefix backend ci`, `ls --all`, `audit` (and `frontend`) | Exit `0` across all checks, **0 vulnerabilities** (`eslint@9.39.5` upstream deprecation notice noted) |
| **Live Atlas Integration Suites** | `npm --prefix backend run test:integration` (`:issues`, `:collaboration`) | All **3 suites passed** (live pings, indexes, RBAC, rollback Tests A–C, concurrency Test D ×3 rounds, cleanup) |
| **Live HTTP & Headless Chrome E2E** | `gpt/qa7/http.cjs`, `focused.cjs`, `recovery.cjs` | Verified `73`-request live HTTP + `SIGINT` shutdown, `73`-request dual-mode E2E (`5173`/`4173`), simulated `429` `Retry-After` recovery, responsive viewports (`1440`–`390`), XSS/CORS checks |

Details live in [`docs/TESTING.md`](docs/TESTING.md), [`docs/QA_REPORT.md`](docs/QA_REPORT.md), and [`docs/FINAL_VERIFICATION.md`](docs/FINAL_VERIFICATION.md).

---

## AI-Assisted Development

Genuine AI assistance across FixFlow is tracked strictly per tool without overwriting prior records:

- **Code0 (Phases 1 & 1.5):** Used for project initialization, backend/frontend dependency scaffolding, `.gitignore` and `.env.example` setup, initial security audits, dependency remediation planning, and initial lockfile correction attempts (documented with tracked `.code0/tasks/` references in [`docs/CODE0_USAGE_LOG.md`](docs/CODE0_USAGE_LOG.md)). *Phase 1.5 left minor transitive metadata carry-overs later resolved cleanly with official `npm install`/`npm ci` in Phases 3 and 6.*
- **Antigravity (Phases 2, 3, 4, 5, 7 & 8):** Implemented backend architecture, authentication/RBAC, issue lifecycle, comments/activity/transactions/dashboard stats, full-stack Phase 7 QA & live Atlas testing, and Phase 8 documentation/submission packaging ([`docs/ANTIGRAVITY_USAGE_LOG.md`](docs/ANTIGRAVITY_USAGE_LOG.md)).
- **Codex (Phase 6 Follow-Up):** Reviewed the Phase 6 frontend baseline, added lazy dashboard bundle splitting, `Retry-After` exposure/recovery, modal focus management, stale comment request cancellation, paginated developer directory context, contrast improvements, verification screenshots, and expanded frontend Vitest coverage ([`docs/ANTIGRAVITY_USAGE_LOG.md`](docs/ANTIGRAVITY_USAGE_LOG.md)).

---

## Known Limitations

- `sessionStorage` access tokens (`1h` expiry) are readable by same-origin scripts (mitigated by strict plain-text JSX rendering) and logout clears browser state without server-side token blacklisting.
- High-volume multi-tab automation from one IP can hit the `100 req / 15m` `/api/*` rate limit (`429`); standard single-user workflows remain well under quota and `Retry-After` countdown recovery handles throttling cleanly.
- Offset pagination (`MAX_OFFSET = 10000`) and escaped regex search fit team-scale datasets; Atlas Search and cursor pagination are recommended at larger scale.
- Live browser checks sampled headless Chromium (`390px`–`1440px`); non-Chromium engines and assistive screen readers were not verified.
- Prior Atlas password rotation (from early setup templates) remains developer-controlled.

---

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — System design, data models, transactions, concurrency & Mermaid diagrams
- [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md) — Complete REST API specification & error envelopes
- [`docs/QA_REPORT.md`](docs/QA_REPORT.md) — Phase 7 end-to-end QA report, security audit & responsive findings
- [`docs/TESTING.md`](docs/TESTING.md) — Automated, integration & manual verification guides
- [`docs/FINAL_VERIFICATION.md`](docs/FINAL_VERIFICATION.md) — Phase-by-phase verified execution logs
- [`docs/DEVELOPMENT_LOG.md`](docs/DEVELOPMENT_LOG.md) — Chronological implementation history (Phases 1–8)
- [`docs/CODE0_USAGE_LOG.md`](docs/CODE0_USAGE_LOG.md) — Genuine Phase 1 / 1.5 Code0 evidence log
- [`docs/ANTIGRAVITY_USAGE_LOG.md`](docs/ANTIGRAVITY_USAGE_LOG.md) — Antigravity & Codex activity logs
- [`docs/DEVELOPER_GUIDE.md`](docs/DEVELOPER_GUIDE.md) — Technical & interview study guide + 30 Q&As
- [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) — 3–5 minute video walkthrough script
- [`docs/SUBMISSION_CHECKLIST.md`](docs/SUBMISSION_CHECKLIST.md) — Final pre-submission & independent verification checklist

---

## Author

**Priyadharshan S.**

B.E. Computer Science and Engineering (AI & ML)
