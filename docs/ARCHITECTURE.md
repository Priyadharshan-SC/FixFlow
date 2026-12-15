# FixFlow — Architecture

Phase 1 establishes the repository layout and runnable skeletons only. This
document describes the intended shape so later phases land in known places.

## Repository layout

```
FixFlow/
├── backend/            Node.js + Express API (ES modules)
│   └── src/
│       ├── index.js    Server entry point (minimal in Phase 1)
│       ├── routes/     Route definitions (Phase 2+)
│       ├── controllers/ Request handlers (Phase 2+)
│       ├── models/     Mongoose models (Phase 2+)
│       ├── middleware/ Shared middleware (Phase 2+)
│       └── utils/      Helpers (Phase 2+)
├── frontend/           React + Vite single-page application
│   └── src/            App entry (default Vite template in Phase 1)
├── docs/               Project documentation
├── .env.example        Environment template (root overview)
├── .gitignore
└── README.md
```

## Backend responsibilities

- `backend/src/index.js` boots an Express app: loads environment via
  `dotenv`, applies baseline middleware (`helmet`, `cors`, `express.json()`,
  `morgan` outside production), and listens on `PORT` (default 5000).
- Phase 1 has **no** database connection, authentication, or business APIs.
  The folders above are reserved, empty (`.gitkeep` only), for Phase 2.
- Phase 2 (Backend Foundation) is expected to add the MongoDB connection,
  models, routes/controllers, and auth middleware in those folders without
  restructuring the project.

## Frontend responsibilities

- `frontend/` is a Vite + React (JavaScript) scaffold. `src/main.jsx`
  renders `src/App.jsx`, which is still the default Vite template entry.
- `react-router-dom`, `axios`, and `lucide-react` are installed for later
  phases; none are used by Phase 1 code.
- The frontend will call the backend API using `VITE_API_BASE_URL`
  (see `frontend/.env.example`) once API phases begin.

## Configuration and Git hygiene

- Real `.env` files and `node_modules/` are excluded by the root
  `.gitignore`; `.env.example` files (root, `backend/`, `frontend/`) are
  tracked templates with placeholder values only — never secrets.
- The existing Git remote and branch configuration are preserved.

## Phase 1 scope boundary

Out of scope for Phase 1 (strict restrictions): authentication, MongoDB
models, issue/business APIs, frontend pages/UI, extra dependencies, and any
Phase 2 work.
