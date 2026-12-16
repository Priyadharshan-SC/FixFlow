# FixFlow

FixFlow is a MERN-stack issue and incident management platform (MongoDB, Express, React, Node.js) built for software development teams.

**Current status:** Phase 1 (Project Initialization), Phase 1.5 (Security Remediation), Phase 2 (Backend Foundation), Phase 3 (Database and Authentication), Phase 4 (Issue Management), and **Phase 5 (Comments, Activity History, and Dashboard Statistics)** are **complete and verified (PASS)**. All `72/72` automated backend tests, all three live MongoDB Atlas integration suites (`test:integration`, `test:integration:issues`, `test:integration:collaboration` including real rollback & concurrency tests), live `npm --prefix backend start` HTTP checks across all Phase 2–5 endpoints, live `SIGINT` graceful shutdown, `npm ci`, and security audits (`0` vulnerabilities) pass. Backend business functionality is complete; Phase 6 (Frontend UI) arrives next after resolving the deferred frontend `npm ls` lockfile mismatch.

> **Carry-over note from Phase 1.5:** `npm --prefix backend ls --all` (`exit 0`) and both `npm audit` checks (`0` vulnerabilities, `exit 0`) pass. `npm --prefix frontend ls --all` still exits `1` due to an unresolved Phase 1.5 lockfile mismatch on `react-router@7.18.7` (intentionally untouched; deferred until before Phase 6).

## Technology stack

| Layer | Technology |
| --- | --- |
| Backend | Node.js (`v24.18.0`), Express `4.22.3` (ES modules), Mongoose `9.13.6` (`kareem` `3.4.1`, `mongodb` `7.9.1`), Zod `4.6.7`, bcryptjs `2.4.3`, jsonwebtoken `9.0.3`, dotenv `16.6.1`, Helmet `8.3.1`, CORS `2.8.6`, Morgan `1.12.1`, Express Rate Limit `7.5.1` |
| Frontend | React `18.3.1`, Vite `8.4.3`, `@vitejs/plugin-react` `5.2.0`, React Router DOM `7.18.7`, Axios `1.22.0`, Lucide React `0.400.0` (Phase 1 scaffold kept) |
| Database | MongoDB Atlas (`User`, `Issue`, `Comment`, and `ActivityLog` models implemented with replica-set multi-document transactions) |
| Testing | Built-in Node.js test runner (`node:test`) |

## Project structure

```text
FixFlow/
├── backend/
│   ├── scripts/
│   │   └── seedAdmin.js          Secure CLI script for admin account creation
│   ├── src/
│   │   ├── config/
│   │   │   ├── database.js       Mongoose connection lifecycle & readiness tracking
│   │   │   └── env.js            dotenv + Zod v4 env validation
│   │   ├── constants/
│   │   │   ├── activity.constants.js Activity action types & comment/activity/dashboard limits
│   │   │   └── issue.constants.js    Status/priority enums, ranking, pagination & workflow
│   │   ├── controllers/
│   │   │   ├── activity.controller.js
│   │   │   ├── auth.controller.js
│   │   │   ├── comment.controller.js
│   │   │   ├── dashboard.controller.js
│   │   │   ├── health.controller.js
│   │   │   ├── issue.controller.js
│   │   │   └── user.controller.js
│   │   ├── middleware/
│   │   │   ├── authenticate.js       Bearer JWT verification & live DB user lookup
│   │   │   ├── authorize.js          Role-based access control middleware
│   │   │   ├── errorHandler.js       Centralized production-safe error handler
│   │   │   ├── notFound.js           404 forwarding middleware
│   │   │   ├── rateLimiter.js        General API + stricter register/login limiters
│   │   │   └── validate.js           Strict Zod body/params/query validation middleware
│   │   ├── models/
│   │   │   ├── ActivityLog.js        Append-only audit trail schema & safe formatters
│   │   │   ├── Comment.js            Immutable team comment schema & author formatter
│   │   │   ├── Issue.js              Mongoose Issue model (issueId, hidden commentRevision, indexes)
│   │   │   └── User.js               Mongoose User model
│   │   ├── routes/
│   │   │   ├── activity.routes.js    GET /api/issues/:id/activity
│   │   │   ├── auth.routes.js        /api/auth/{register,login,me}
│   │   │   ├── comment.routes.js     POST/GET /api/issues/:id/comments
│   │   │   ├── dashboard.routes.js   GET /api/dashboard/{stats,activity}
│   │   │   ├── health.routes.js      GET /api/health
│   │   │   ├── issue.routes.js       /api/issues/* CRUD, assignment & status routes
│   │   │   └── user.routes.js        GET /api/users/developers (admin-only)
│   │   ├── services/
│   │   │   ├── activity.service.js   Validated activity writer & timeline queries
│   │   │   ├── auth.service.js
│   │   │   ├── comment.service.js    Transactional comments & parent write-lock contention
│   │   │   ├── dashboard.service.js  Aggregation stats & role-filtered recent activity
│   │   │   ├── issue.service.js      Transactional issue CRUD, workflow & retention
│   │   │   └── user.service.js       Developer directory query service
│   │   ├── utils/
│   │   │   ├── ApiError.js
│   │   │   ├── ApiResponse.js
│   │   │   ├── asyncHandler.js
│   │   │   ├── gracefulShutdown.js
│   │   │   ├── issueId.js            Cryptographic FF-XXXXXXXX ID generator
│   │   │   ├── jwt.js
│   │   │   ├── password.js
│   │   │   ├── regex.js              Literal regex escaping for safe text searches
│   │   │   └── transaction.js        MongoDB session.withTransaction helper & binders
│   │   ├── validators/
│   │   │   ├── activity.validator.js
│   │   │   ├── auth.validator.js
│   │   │   ├── comment.validator.js
│   │   │   ├── dashboard.validator.js
│   │   │   └── issue.validator.js    Strict body, params & query schemas
│   │   ├── app.js                    Test-friendly Express configuration (phase 5)
│   │   └── index.js                  Startup, DB connection, HTTP listen & signals
│   ├── tests/
│   │   ├── activity.test.js
│   │   ├── app.test.js
│   │   ├── auth.integration.test.js
│   │   ├── auth.test.js
│   │   ├── authorization.test.js
│   │   ├── collaboration.integration.test.js
│   │   ├── comment.test.js
│   │   ├── dashboard.test.js
│   │   ├── env.test.js
│   │   ├── issue.api.test.js
│   │   ├── issue.authorization.test.js
│   │   ├── issue.integration.test.js
│   │   ├── issue.model.test.js
│   │   ├── issue.workflow.test.js
│   │   ├── shutdown.test.js
│   │   ├── transaction.test.js
│   │   └── user.test.js
│   ├── .env.example
│   ├── package.json
│   └── package-lock.json
├── frontend/                     Vite + React scaffold (untouched)
├── docs/                         Architecture, API, Testing, Logs, Verification
├── .env.example                  Root environment overview (placeholders only)
└── .gitignore                    Excludes node_modules/, .env*, dist/, gpt/
```

Details: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Installation and setup

Prerequisites: Node.js (`v24.18.0` or compatible per `engines`), npm, Git, and MongoDB Atlas (or local MongoDB).

### Backend environment & tests

```powershell
Copy-Item backend\.env.example backend\.env
# Configure MONGO_URI and a 32+ byte random JWT_SECRET inside backend/.env

npm --prefix backend ci
npm --prefix backend test
npm --prefix backend run test:integration
npm --prefix backend run test:integration:issues
npm --prefix backend run test:integration:collaboration
npm --prefix backend start
```

### Secure administrator creation

```powershell
npm --prefix backend run seed:admin
```

See [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md) for all endpoints (`GET /`, `/api/health`, `/api/auth/*`, `/api/issues/*`, `/api/users/developers`, `/api/dashboard/*`).

### Frontend setup

```powershell
Copy-Item frontend\.env.example frontend\.env
npm --prefix frontend run dev
npm --prefix frontend run build
```

## Development roadmap

1. **Phase 1 — Project Initialization** ✅ Complete.
2. **Phase 1.5 — Security Remediation & Final Verification** ✅ Backend passed (uncommitted; frontend `npm ls` carry-over deferred before Phase 6).
3. **Phase 2 — Backend Foundation** ✅ Complete & live verified.
4. **Phase 3 — Database Models and Authentication** ✅ Complete & live verified (`PASS`).
5. **Phase 4 — Issue Management** ✅ Complete & live verified (`PASS`).
6. **Phase 5 — Comments and Activity History** ✅ Complete & live verified (`PASS`): `Comment` and append-only `ActivityLog` models, 10 lifecycle events, multi-document transactions (`runInTransaction`), parent `commentRevision` concurrency protection, retained deletion audit policy, team/personal dashboard statistics & recent activity feed, `72/72` automated tests, and live Atlas rollback & concurrency verification.
7. **Phase 6 — Frontend Development**: Resolve `frontend` lockfile carry-over, build UI pages, routing, and API integration.
8. **Phase 7 — Integration and Testing**: End-to-end verification and test coverage.
9. **Phase 8 — Finalization and Submission**: Final polish, documentation audit, and submission prep.

History and verification records live in [`docs/DEVELOPMENT_LOG.md`](docs/DEVELOPMENT_LOG.md) and [`docs/FINAL_VERIFICATION.md`](docs/FINAL_VERIFICATION.md). AI tool usage is documented separately in [`docs/CODE0_USAGE_LOG.md`](docs/CODE0_USAGE_LOG.md) and [`docs/ANTIGRAVITY_USAGE_LOG.md`](docs/ANTIGRAVITY_USAGE_LOG.md).
