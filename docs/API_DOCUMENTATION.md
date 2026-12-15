# FixFlow — API Documentation

## Phase 1 status: no APIs yet

Phase 1 implements **no authentication, no database models, and no business
or issue APIs**. The backend exists so the project boots cleanly and can be
verified; real endpoints arrive in Phase 2 (Backend Foundation) and later.

## The only Phase 1 endpoint

| Method | Path | Purpose |
| ------ | ---- | ------- |
| GET | `/` | Startup check only — returns `{ name: "FixFlow API", phase: 1, status: "running" }` |

Base URL (development default): `http://localhost:5000`
Frontend placeholder: `VITE_API_BASE_URL=http://localhost:5000/api`
(see `.env.example` files).

## Planned structure (future phases)

Endpoints will be documented here as later phases add them, organised by the
backend layout in `backend/src/`:

- `routes/` — route definitions per resource
- `controllers/` — request handlers
- `middleware/` — auth, validation, error handling
- `models/` — MongoDB/Mongoose schemas

No endpoint contracts are defined in Phase 1; do not treat the table above as
an API surface.
