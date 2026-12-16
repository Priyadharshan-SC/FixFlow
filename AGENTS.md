# FixFlow · Frigga Cloud Labs assessment

The repository directory is FlowFix. The application is FixFlow, a MERN issue and incident tracker for software teams. This context comes from the developer's Phase 6 brief and local phase reports.

- Phase 6 integrates the React UI with the existing Express API. Stop at Phase 6 for developer review unless the developer requests further work.
- Start with README.md and docs/ARCHITECTURE.md. Check docs/API_DOCUMENTATION.md against backend/src/routes, validators, controllers and services before changing request shapes or permissions.
- Keep JavaScript, Vite, React Router, Tailwind v4, Axios, Context, Lucide and Recharts. Use the existing components, theme variables and API modules.
- Preserve server enforcement of roles, ownership, workflow and transactions. Public registration creates developers. Use the existing seed:admin process for administrators.
- Keep environment files, credentials and bearer tokens private. Use isolated temporary data for live tests and clean up only records created by the test.
- Run npm --prefix frontend run lint, npm --prefix frontend test, npm --prefix frontend run build and npm --prefix backend test. Distinguish mocked tests from live browser evidence.
- Preserve previous work and local gpt/phase-* review packages. Keep Code0, Antigravity and Codex contributions separate in reports. Do not commit or push without a request.

