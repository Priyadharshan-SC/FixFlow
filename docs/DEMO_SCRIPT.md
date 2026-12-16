# FixFlow — Demonstration Video Script (3–5 Minutes)

**Recording Safety Checklist:**
- Close terminal windows containing `.env` contents, `MONGO_URI`, `JWT_SECRET`, or full JWT strings.
- Use temporary demo emails (`demo.dev@example.com` or seeded demo admin) and a clean dark-mode workspace at `1440x900`.
- Keep narration accurate: highlight design decisions and AI-assisted development transparently without claiming every line was typed manually.

---

### 1. Introduction (0:00 – 0:20 · 20s)

> *[Show FixFlow login screen at `/login`, then log in or start on Dashboard]*
>
> "Hi, I'm Priyadharshan, and this is **FixFlow** — a MERN issue and incident tracking platform I built for software engineering teams. FixFlow solves a straightforward problem: teams need structured issue reporting, explicit developer ownership, controlled status transitions, and reliable activity history instead of losing bugs in chat threads."

### 2. Dashboard Telemetry (0:20 – 0:50 · 30s)

> *[Navigate across `/dashboard` overview cards, charts, personal workload, and recent activity feed]*
>
> "After logging in, the dashboard renders live MongoDB aggregation metrics in one `$group` query — total, open, in-progress, and resolved counts, resolution percentage, status and priority charts loaded lazily with React.lazy, my personal assigned/reported counts, and a role-filtered activity feed at the bottom."

### 3. Developer Workflow: Report, Search & Open (0:50 – 1:35 · 45s)

> *[Click `+ New Issue`, fill Title, Description, Priority = High, submit → view created issue → navigate to `/issues`, search `FF-...` or keyword, filter, click back into issue detail]*
>
> "As a developer registered through public signup, creating an issue always starts unassigned in `Open` status with a server-generated `FF-` identifier. In the All Issues view, search is debounced, regex-escaped on the backend, and synced to URL query parameters so filtering, sorting by business priority, and browser navigation stay consistent."

### 4. Administrator Workflow: Triage & Assignment (1:35 – 2:20 · 45s)

> *[Switch to Administrator session / browser profile, open the issue, change priority or assign to the Developer account, show blocked transition notice if unassigned]*
>
> "Now signed in as an administrator — seeded securely via CLI rather than public registration — I have triage privileges that developers don't: I can update priority after creation, reopen resolved work, delete issues, and assign developers from the admin-only developer directory. Notice FixFlow enforces assignment before an issue can move to `In Progress`."

### 5. Assigned Developer Workflow: Progress, Discussion & Resolve (2:20 – 3:05 · 45s)

> *[Switch back to Assigned Developer session, open `My Issues`, click `Start work (In Progress)`, post an immutable comment, click `Mark as resolved`]*
>
> "Back in the assigned developer's workspace under `My Issues`, the developer can now transition this assigned issue from `Open` to `In Progress`, post immutable debugging comments stored in their own collection, and mark it `Resolved`. Unrelated developers or unassigned attempts are rejected on the backend with `403` or `409`."

### 6. Activity History & Audit Retention (3:05 – 3:35 · 30s)

> *[Scroll to Activity Timeline on the issue detail page showing created, priority/assignment, status transitions, comment, actor names, and timestamps]*
>
> "Below the discussion sits the append-only Activity Timeline showing every state change with actor identity, old and new values, and timestamps. If an administrator later deletes an issue, its comments are deleted transactionally, developer feeds omit it, and admins see only a minimal deletion tombstone."

### 7. Engineering Architecture & Verification (3:35 – 4:20 · 45s)

> *[Briefly show project structure or architecture diagram in `README.md` / test run summary]*
>
> "Under the hood, FixFlow separates a pure Express `createApp` factory from MongoDB startup and graceful `SIGINT` shutdown. Protected routes verify HS256 JWTs and re-query the database user on every call so role checks stay current. Every mutation and activity log runs sequentially inside a MongoDB multi-document transaction (`session.withTransaction`), and a hidden `commentRevision` lock prevents concurrent comments and deletions from leaving orphaned comments. All 93 automated unit/component tests and 3 live MongoDB Atlas integration suites—including rollback and concurrency proofs—pass cleanly."

### 8. Closing (4:20 – 4:35 · 15s)

> *[Show GitHub README documentation overview]*
>
> "I planned, verified, and documented this system across development phases—using Code0 for initial scaffolding and dependency remediation, followed by Antigravity and Codex for backend engineering, UI integration, and QA—with full documentation and evidence logs inside the repository. Thanks for watching."
