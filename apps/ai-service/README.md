# Orbit Agent Service

> **Secondary capability status:** AI capabilities remain part of Orbit's architecture but are temporarily deprioritised. The primary development focus is the programming practical examination environment. AI capabilities will be revisited after the core practical experience is implemented and stabilised.

The Python 3.12+ FastAPI process owns local agent task orchestration, its single-worker queue, lifecycle, durable history, cancellation, and restart recovery. Orbit Desktop supervises the process and calls its authenticated versioned API over loopback; the desktop remains a client and does not orchestrate tasks.

## Local runtime

From this directory, install the declared dependencies with `uv sync`. Orbit starts the service on `127.0.0.1` when the Agents panel is opened, using this project's `.venv` when available (or Python 3.12+ via `py -3` on Windows or `python3` elsewhere). The supervisor generates a fresh bearer token for the process and stores the SQLite database under Electron's per-user application data directory. Database migrations run on startup.

For service tests, run `uv run pytest -q` and `uv run ruff check app tests`. A workspace-local pytest temp directory can be selected with `--basetemp=.pytest-tmp` on systems where the default temporary directory is not writable.

## API and credentials

Routes are under `/api/v1`; all routes require the supervisor's bearer token. The service binds only to loopback and disables its interactive API documentation. OpenRouter credentials are never passed in the process environment or persisted by Python. Electron supplies them in memory with each authenticated task submission/resume/retry request. They are validated as secret request values and are excluded from task records, events, and API responses.

Only the two configured OpenRouter models are enabled. Tasks retain prompts, selected context, responses, model/provider identifiers, attempt states, and activity events in local SQLite until the user deletes a task. Model changes apply to later turns without discarding earlier messages. The service does not store hidden reasoning. Requests marked `OUTCOME_UNKNOWN` are never automatically resubmitted; retrying one requires explicit user confirmation because the provider may already have processed it.

This milestone deliberately provides no filesystem, shell, terminal, code-editing, or test-running tools. Agent responses cannot directly modify the workspace.
