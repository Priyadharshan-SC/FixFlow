# FixFlow — API Documentation

REST API specification for FixFlow backend (`backend/src/`). Base URL (development default): `http://localhost:5000`.

---

## Response Envelopes & Common Status Codes

- **Success:** `{ "success": true, "message": "...", "data": { ... } }`
- **Error:** `{ "success": false, "message": "...", "errors"?: [{ "path": "...", "message": "..." }] }`

| Status | Meaning | Typical Cause |
| --- | --- | --- |
| `400` | Bad Request | Zod schema validation failure, unknown/spoofed field, malformed JSON, invalid `ObjectId` |
| `401` | Unauthorized | Missing, malformed, expired, or invalid Bearer JWT, or bad login credentials |
| `403` | Forbidden | Insufficient role permissions (e.g. developer calling admin endpoint) or disallowed CORS origin |
| `404` | Not Found | Unmatched route or nonexistent/deleted `Issue` |
| `409` | Conflict | Duplicate email on register, invalid workflow transition, or concurrent mutation collision |
| `413` | Payload Too Large | JSON body exceeds `1mb` |
| `429` | Too Many Requests | IP rate limiter triggered (`Retry-After` response header exposed via CORS) |
| `500` | Internal Server Error | Unexpected unhandled exception (details/stack suppressed in production) |
| `503` | Service Unavailable | `/api/health` when MongoDB `readyState !== 1` |

> **Identifier Distinction:** Route parameters (`:id`) use the 24-hex MongoDB **ObjectId** (`_id` / `id`), whereas the human-readable identifier **`issueId`** (`FF-XXXXXXXX`) is auto-generated server-side and searchable via `GET /api/issues?search=FF-...`.

---

## 1. Core & Health Endpoints

### `GET /` — API Startup Check

- **Access:** Public (mounted before rate limiter).
- **Response (`200 OK`):** `{ "name": "FixFlow API", "phase": 5, "status": "running" }`

### `GET /api/health` — Database & Service Health

- **Access:** Public (exempt from `/api` rate limiter).
- **Response (`200 OK` connected / `503` disconnected):**
  ```json
  {
    "success": true,
    "message": "FixFlow API is healthy",
    "data": {
      "application": "FixFlow",
      "status": "healthy",
      "database": "connected",
      "uptime": 120,
      "timestamp": "2026-12-16T00:00:00.000Z"
    }
  }
  ```

---

## 2. Authentication Endpoints (`/api/auth`)

### `POST /api/auth/register`

- **Access:** Public (strict limiter: `5` requests / `15` min per IP). Always assigns `role: "developer"`.
- **Request Body (strict):**
  ```json
  {
    "name": "Demo Developer",
    "email": "developer@example.com",
    "password": "ExamplePassword123!"
  }
  ```
- **Validation:** `name` (`2–80` trimmed), `email` (lowercase valid email), `password` (`>= 8` chars, `<= 72` UTF-8 bytes). Any extra fields (such as `role`) return `400`.
- **Responses:** `201 Created` (`{ "user": { "id", "name", "email", "role" }, "token": "<ACCESS_TOKEN>" }`), `400`, `409` duplicate email, `429`.

### `POST /api/auth/login`

- **Access:** Public (strict limiter: `10` requests / `15` min per IP).
- **Request Body (strict):** `{ "email": "developer@example.com", "password": "<PASSWORD>" }`
- **Responses:** `200 OK` (`{ user, token }`), `400`, `401` (`"Invalid email or password"` regardless of account existence), `429`.

### `GET /api/auth/me`

- **Access:** Authenticated (`Authorization: Bearer <ACCESS_TOKEN>`). Reloads live user profile from MongoDB.
- **Responses:** `200 OK` (`{ "user": { "id", "name", "email", "role" } }`), `401`, `429`.

---

## 3. Issue Management Endpoints (`/api/issues`)

All `/api/issues*` routes require `Authorization: Bearer <ACCESS_TOKEN>`.

### `POST /api/issues` — Create Issue

- **Access:** Admin, Developer.
- **Request Body (strict):**
  ```json
  {
    "title": "Login API returns an unexpected error",
    "description": "Submitting valid credentials occasionally returns HTTP 500.",
    "priority": "high"
  }
  ```
  - `title` (`5–150` trimmed), `description` (`10–5000` trimmed), optional `priority` (`low | medium | high | critical`, default `medium`).
  - Always initializes `status: "open"`, `assignee: null`, `resolvedAt: null`, `reporter` from `req.user`, and cryptographic `issueId`. Supplying restricted fields returns `400`.
- **Responses:** `201 Created` (`{ issue }`), `400`, `401`, `429`.

### `GET /api/issues` — List, Search, Filter & Sort Issues

- **Access:** Admin, Developer.
- **Query Parameters (strict — unknown keys return `400`):**
  - `page` (positive int, default `1`), `limit` (`1–100`, default `10`; `(page - 1) * limit <= 10000`)
  - `search` (max `100` chars; escaped literal case-insensitive match across `issueId`, `title`, `description`)
  - `status` (`open | in_progress | resolved`), `priority` (`low | medium | high | critical`)
  - `assignee` (24-hex ObjectId or `"unassigned"`), `reporter` (24-hex ObjectId)
  - `assignedToMe` / `reportedByMe` (`"true"` or `"false"` strictly — `"yes"`/`"1"`/`"0"` rejected with `400`; combining conflicting `assignee`+`assignedToMe` or `reporter`+`reportedByMe` returns `400`)
  - `sortBy` (`createdAt | updatedAt | priority`, default `createdAt`), `sortOrder` (`asc | desc`, default `desc`). `priority` uses `$switch` rank (`critical: 4 > high: 3 > medium: 2 > low: 1`) with deterministic `_id` tiebreak.
- **Response (`200 OK`):** `{ "issues": [...], "pagination": { "page", "limit", "totalItems", "totalPages", "hasNextPage", "hasPreviousPage" } }` (`400`, `401`).

### `GET /api/issues/:id` — Get Issue Details

- **Access:** Admin, Developer.
- **Responses:** `200 OK` (`{ issue }`), `400` invalid ObjectId, `401`, `404` nonexistent.

### `PATCH /api/issues/:id` — Edit Issue

- **Access:** Admin (`title`, `description`, `priority` on any issue); Developer (`title`, `description` on **own `open`** issues only; `403` on priority change, non-open issue, or another user's issue).
- **Request Body (strict):** At least one of `title`, `description`, or `priority`. Rejects `status`, `assignee`, `reporter`, `issueId`, `resolvedAt` with `400`.
- **Behavior:** Atomic conditional update + transactional `issue_updated` / `priority_changed` activity logging (no-op saves do not emit duplicate logs).
- **Responses:** `200 OK` (`{ issue }`), `400`, `401`, `403`, `404`, `409` concurrent modification conflict.

### `PATCH /api/issues/:id/assign` — Assign or Unassign Developer

- **Access:** Admin only (`403` for developers).
- **Request Body (strict):** `{ "assigneeId": "<DEVELOPER_OBJECT_ID>" }` or `{ "assigneeId": null }` to clear.
- **Constraints:** Target user must exist (`404`) and hold role `developer` (`400`). `in_progress` issues cannot be unassigned (`409`). `resolved` issues cannot be assigned or unassigned until reopened (`409`). No-op saves return `200` cleanly.
- **Responses:** `200 OK` (`{ issue }`), `400`, `401`, `403`, `404`, `409`.

### `PATCH /api/issues/:id/status` — Workflow Status Transition

- **Access:** Admin or currently assigned developer (`open → in_progress`, `in_progress → resolved`); **Admin only** (`resolved → open`).
- **Request Body (strict):** `{ "status": "open" | "in_progress" | "resolved" }`
- **Workflow Constraints:**
  - Moving `open → in_progress` requires a non-null `assignee` (`409` if unassigned).
  - Moving `in_progress → resolved` sets `resolvedAt`.
  - Admin reopening `resolved → open` clears `resolvedAt` while keeping `assignee`.
  - Disallowed shortcuts (`open → resolved`, `resolved → in_progress`, `in_progress → open`) return `409`.
  - Unrelated developers (or developer attempting `resolved → open`) return `403`.
- **Responses:** `200 OK` (`{ issue }`), `400`, `401`, `403`, `404`, `409`.

### `DELETE /api/issues/:id` — Permanently Delete Issue

- **Access:** Admin only (`403` for developers).
- **Behavior:** Runs inside one MongoDB transaction: deletes the `Issue` and all associated `Comment` documents, retains historical `ActivityLog` documents, and records one minimal `issue_deleted` tombstone (`changes: []`).
- **Responses:** `200 OK` (`{ "id": "<OBJECT_ID>", "issueId": "FF-..." }`), `400`, `401`, `403`, `404`.

---

## 4. Comments & Activity Endpoints (`/api/issues/:id/*`)

### `POST /api/issues/:id/comments` — Add Immutable Comment

- **Access:** Admin, Developer (supported on `open`, `in_progress`, and `resolved` issues). Comments cannot be edited or individually deleted.
- **Request Body (strict):** `{ "content": "Plain text observation" }` (`1–2000` trimmed characters; extra keys rejected with `400`).
- **Behavior:** Atomically increments hidden `Issue.commentRevision` (preventing concurrent deletion orphans without mutating `Issue.updatedAt`), creates `Comment`, and appends `comment_added` activity in one transaction.
- **Responses:** `201 Created` (`{ comment }`), `400`, `401`, `404`, `409`.

### `GET /api/issues/:id/comments` — Retrieve Issue Comments

- **Access:** Admin, Developer.
- **Query Parameters (strict):** `page` (default `1`), `limit` (`1–100`, default `20`; `(page - 1) * limit <= 10000`).
- **Response (`200 OK`):** Newest-first paginated `{ comments, pagination }` (`404` if issue missing/deleted).

### `GET /api/issues/:id/activity` — Retrieve Issue Timeline

- **Access:** Admin, Developer.
- **Query Parameters (strict):** `page` (default `1`), `limit` (`1–100`, default `20`; `(page - 1) * limit <= 10000`).
- **Controlled `action` Values:** `issue_created`, `issue_updated`, `priority_changed`, `issue_assigned`, `issue_reassigned`, `issue_unassigned`, `status_changed`, `issue_reopened`, `comment_added`, `issue_deleted`.
- **Responses:** `200 OK` (`{ activities, pagination }`), `400`, `401`, `404` if issue nonexistent/deleted.

---

## 5. Developer Directory & Dashboard Endpoints

### `GET /api/users/developers`

- **Access:** Admin only (`403` for developers).
- **Query Parameters (strict):** `page` (default `1`), `limit` (`1–100`, default `10`), `search` (max `100` chars, case-insensitive match on `name` or `email`).
- **Response (`200 OK`):** `{ "developers": [{ "id", "name", "email", "role" }], "pagination": { ... } }` (`400`, `401`, `403`).

### `GET /api/dashboard/stats`

- **Access:** Admin, Developer (any query params return `400`).
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Dashboard statistics retrieved successfully",
    "data": {
      "overview": {
        "totalIssues": 4,
        "openIssues": 1,
        "inProgressIssues": 1,
        "resolvedIssues": 2,
        "unassignedIssues": 1,
        "resolutionRate": 50
      },
      "priorityDistribution": { "low": 1, "medium": 1, "high": 1, "critical": 1 },
      "personal": { "reportedByMe": 2, "assignedToMe": 1, "activeAssignedToMe": 0, "resolvedAssignedToMe": 1 }
    }
  }
  ```

### `GET /api/dashboard/activity`

- **Access:** Admin, Developer.
- **Query Parameters (strict):** `limit` (`1–50`, default `10`).
- **Role Visibility Filtering (applied before `$limit`):**
  - **Developers** receive events strictly for active existing issues (`issueDeleted: false`).
  - **Administrators** receive events for existing issues plus minimal `issue_deleted` tombstones (`issueTitle: null`, `issueDeleted: true`, `changes: []`) without leaking deleted issue bodies or comments.
- **Response (`200 OK`):** `{ "activities": [{ "id", "issue", "issueId", "issueTitle", "issueDeleted", "actor", "action", "changes", "createdAt" }] }` (`400`, `401`).

---

## 6. Frontend Client Integration Notes

- `frontend/src/api/client.js` reads `import.meta.env.VITE_API_BASE_URL` (default `http://localhost:5000/api`), sets a `15s` timeout, attaches `Authorization: Bearer` tokens from `sessionStorage`, and forwards `401` responses outside credential endpoints (`/auth/login`, `/auth/register`) to `AuthContext`.
- `IssuesExplorer` debounces search (`300ms`), synchronizes filter/sort/pagination state to URL query parameters (keeping `assignedToMe=false` / `reportedByMe=false` explicit), and aborts superseded requests with `AbortController`.
- HTTP `429` responses expose the `Retry-After` header via CORS so `AuthContext` and page error states display explicit cooldown timers.
