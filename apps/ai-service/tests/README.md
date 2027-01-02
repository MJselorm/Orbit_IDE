# AI Service Tests

Run the service test suite from `apps/ai-service`:

```powershell
uv run pytest -q
```

The current automated suite contains 25 tests covering service/API behavior, authentication and assessment authorization helpers, agent-task lifecycle, and persistence behavior. Tests use isolated/local test configuration; passing tests do not verify a live Neon connection or a desktop renderer-to-service practical workflow.

The Electron desktop starts this service on loopback with a per-profile SQLite URL. To test a separately configured Postgres deployment, use a disposable Neon branch and the versioned Alembic migrations; do not point a local test suite at production data.
