# FixFlow — API Documentation

## Phase 5 status

Phase 5 completes the backend with immutable issue comments (`/api/issues/:id/comments`), per-issue activity timelines (`/api/issues/:id/activity`), team/personal dashboard statistics (`/api/dashboard/stats`), and recent activity feeds (`/api/dashboard/activity`), backed by MongoDB replica-set multi-document transactions. Phase 6 frontend UI comes next.

Base URL (development default): `http://localhost:5000`

## Standardized response envelopes

- **Success:** `{ "success": true, "message": "...", "data": { ... } }`
- **Error:** `{ "success": false, "message": "...", "errors"?: [...] }`

---

## Core & Authentication Endpoints (Preserved)

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `GET` | `/` | Public | Returns `{ name: "FixFlow API", phase: 5, status: "running" }` |
| `GET` | `/api/health` | Public (rate-limit exempt) | `200` connected / `503` disconnected |
| `POST` | `/api/auth/register` | Public (`5/15m`) | `201` developer registration (`400`, `409`, `429`) |
| `POST` | `/api/auth/login` | Public (`10/15m`) | `200` login (`400`, `401`, `429`) |
| `GET` | `/api/auth/me` | Authenticated | `200` current profile (`401`) |

---

## Issue Management Endpoints (`/api/issues`)

All `/api/issues` endpoints require `Authorization: Bearer <ACCESS_TOKEN>` (`401` if missing/invalid).

### 1. Create Issue — `POST /api/issues`

- **Access:** Admin, Developer
- **Request Body:** Strict (`title` 5–150 chars, `description` 10–5000 chars, optional `priority`: `low | medium | high | critical`, default `medium`). Supplying `reporter`, `assignee`, `status`, `issueId`, or `resolvedAt` returns `400`.
  ```json
  {
    "title": "Login API returns an unexpected error",
    "description": "The login endpoint returns HTTP 500 when valid credentials are submitted.",
    "priority": "high"
  }
  ```
- **Response (`201 Created`):**
  ```json
  {
    "success": true,
    "message": "Issue created successfully",
    "data": {
      "issue": {
        "id": "ISSUE_OBJECT_ID",
        "issueId": "FF-A83D91C2",
        "title": "Login API returns an unexpected error",
        "description": "The login endpoint returns HTTP 500 when valid credentials are submitted.",
        "priority": "high",
        "status": "open",
        "reporter": { "id": "USER_ID", "name": "Demo Developer", "role": "developer" },
        "assignee": null,
        "resolvedAt": null,
        "createdAt": "2026-12-16T05:00:00.000Z",
        "updatedAt": "2026-12-16T05:00:00.000Z"
      }
    }
  }
  ```

### 2. List Issues — `GET /api/issues`

- **Access:** Admin, Developer
- **Query Parameters:**
  - `page` (positive int, default `1`), `limit` (1–100, default `10`; `(page - 1) * limit <= 10000`)
  - `search` (max 100 chars; literal escaped case-insensitive match across `issueId`, `title`, `description`)
  - `status` (`open | in_progress | resolved`), `priority` (`low | medium | high | critical`)
  - `assignee` (ObjectId or `unassigned`), `reporter` (ObjectId)
  - `assignedToMe` (`true` filters assigned issues, `false` disables filter), `reportedByMe` (`true` / `false`) — invalid strings such as `yes`/`1`/`0` return `400`, and conflicting pairs (`assignee` + `assignedToMe`, `reporter` + `reportedByMe`) return `400`
  - `sortBy` (`createdAt | updatedAt | priority`, default `createdAt`), `sortOrder` (`asc | desc`, default `desc`). `priority` sorts by business rank (`critical > high > medium > low`) with `_id` tiebreaker.
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Issues retrieved successfully",
    "data": {
      "issues": [],
      "pagination": {
        "page": 1,
        "limit": 10,
        "totalItems": 0,
        "totalPages": 0,
        "hasNextPage": false,
        "hasPreviousPage": false
      }
    }
  }
  ```

### 3. Get Issue by ID — `GET /api/issues/:id`

- **Access:** Admin, Developer
- **Responses:** `200 OK` (`{ issue }`), `400` malformed ObjectId, `404` nonexistent.

### 4. Edit Issue — `PATCH /api/issues/:id`

- **Access:** Admin (any issue: `title`, `description`, `priority`); Developer (own `open` issues only: `title`, `description` — cannot modify `priority`).
- **Behavior:** Requires at least one editable field; rejects `status`, `assignee`, `reporter`, `issueId`, `resolvedAt` (`400`). Uses atomic conditional update (`409` on concurrent state change).
- **Responses:** `200`, `400`, `403`, `404`, `409`.

### 5. Assign / Unassign Developer — `PATCH /api/issues/:id/assign`

- **Access:** Admin only (`403` for developers).
- **Request Body:** `{ "assigneeId": "DEVELOPER_USER_ID" }` or `{ "assigneeId": null }` to unassign.
- **Rules:** Target user must exist (`404`) and hold `'developer'` role (`400`). `open` issues can be assigned/reassigned/unassigned; `in_progress` issues can be reassigned but not left unassigned (`409`); `resolved` issues cannot be reassigned until reopened (`409`). Repeating the same developer is a harmless no-op (`200`).

### 6. Update Status — `PATCH /api/issues/:id/status`

- **Access:** Admin or currently assigned developer (`open -> in_progress`, `in_progress -> resolved`); Admin only (`resolved -> open`).
- **Request Body:** `{ "status": "in_progress" }`
- **Rules:** Requires valid assignee before `in_progress` (`409` if unassigned). Sets `resolvedAt` on `resolved`; clears `resolvedAt` and retains assignee on reopen. Invalid shortcuts (`open -> resolved`, `resolved -> in_progress`, `in_progress -> open`) return `409`. Developer reopen or unrelated developer attempt returns `403`.

### 7. Delete Issue — `DELETE /api/issues/:id`

- **Access:** Admin only (`403` for developers).
- **Behavior:** Inside a multi-document transaction, deletes the `Issue` document and all belonging `Comment`s, retains historical `ActivityLog` entries, and appends a minimal `issue_deleted` event.
- **Responses:** `200 OK` (`{ id, issueId }`), `400`, `403`, `404`.

---

## Comments & Issue Activity Endpoints (`/api/issues/:id/*`)

### 8. Add Comment — `POST /api/issues/:id/comments`

- **Access:** Admin, Developer (allowed on `open`, `in_progress`, and `resolved` issues). Comments are immutable after creation; treat `content` as plain text in UI rendering.
- **Request Body:** Strict `{ "content": "..." }` (`1–2000` chars trimmed; rejects `author`, `issue`, `role`, timestamps, and whitespace-only strings with `400`).
- **Behavior:** Atomically increments hidden `Issue.commentRevision` (without modifying `Issue.updatedAt`), inserts `Comment`, and appends a `comment_added` activity inside one MongoDB transaction.
- **Responses:** `201 Created` (`{ comment }`), `400`, `401`, `404`, `409`.

### 9. Retrieve Issue Comments — `GET /api/issues/:id/comments`

- **Access:** Admin, Developer.
- **Query Parameters:** `page` (default `1`), `limit` (`1–100`, default `20`; `(page - 1) * limit <= 10000`).
- **Response (`200 OK`):** Newest-first paginated `{ comments, pagination }` (`404` if issue nonexistent/deleted; `400` on invalid params).

### 10. Retrieve Issue Activity Timeline — `GET /api/issues/:id/activity`

- **Access:** Admin, Developer.
- **Query Parameters:** `page` (default `1`), `limit` (`1–100`, default `20`; `(page - 1) * limit <= 10000`).
- **Action Values:** `issue_created`, `issue_updated`, `priority_changed`, `issue_assigned`, `issue_reassigned`, `issue_unassigned`, `status_changed`, `issue_reopened`, `comment_added`, `issue_deleted`.
- **Response (`200 OK`):** `{ activities, pagination }` sorted newest-first with sanitized `actor: { id, name, role }` and resolved assignee summaries (`previousUser`/`newUser`). Returns `404` if issue nonexistent or deleted.

---

## Dashboard Endpoints (`/api/dashboard/*`)

### 11. Team & Personal Statistics — `GET /api/dashboard/stats`

- **Access:** Admin, Developer (personal stats always computed from `req.user`; unexpected query params return `400`).
- **Response (`200 OK`):** `{ overview: { totalIssues, openIssues, inProgressIssues, resolvedIssues, unassignedIssues, resolutionRate }, priorityDistribution: { low, medium, high, critical }, personal: { reportedByMe, assignedToMe, activeAssignedToMe, resolvedAssignedToMe } }`.
- `resolutionRate` equals `resolvedIssues / totalIssues * 100` rounded to 1 decimal place (`0` when `totalIssues === 0`).

### 12. Recent Activity Feed — `GET /api/dashboard/activity`

- **Access:** Admin, Developer.
- **Query Parameters:** `limit` (`1–50`, default `10`).
- **Visibility Rules:** Applied before `$limit`. Developers receive events only for existing issues (`issueDeleted: false`). Admins receive events for existing issues plus minimal `issue_deleted` tombstones (`issueTitle: null`, `issueDeleted: true`, `changes: []`), never exposing deleted issue descriptions or comment text.
- **Response (`200 OK`):** `{ activities: [{ id, issue, issueId, issueTitle, issueDeleted, actor, action, changes, createdAt }] }`.

---

## Developer Directory Endpoint (`/api/users/developers`)

### `GET /api/users/developers`

- **Access:** Admin only (`403` for developers).
- **Query Parameters:** `page` (default `1`), `limit` (1–100, default `10`), `search` (max 100 chars, case-insensitive escaped match on `name` or `email`).
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Developers retrieved successfully",
    "data": {
      "developers": [
        { "id": "USER_ID", "name": "Demo Developer", "email": "developer@example.com", "role": "developer" }
      ],
      "pagination": {
        "page": 1,
        "limit": 10,
        "totalItems": 1,
        "totalPages": 1,
        "hasNextPage": false,
        "hasPreviousPage": false
      }
    }
  }
  ```
