# Database and Persistence Architecture

**Audit status:** Current desktop practicals remain profile-local. The linked Neon/Postgres schema was migrated during earlier database setup, but this audit made no schema changes and moved no data.

## Current data map

| Data | Current store | Runtime use |
|---|---|---|
| Practical courses, exams, questions, starter files, and test cases | `practical-catalog.json` under Electron `app.getPath("userData")` | Read/written by Electron main-process practical IPC; hidden tests are excluded from renderer reads. |
| Practical attempts and grading summaries | `practical-attempts.json` under Electron `userData` | Written locally after confirmation or timer expiry; local report computation reads this file. |
| Workspace/session layout, diagnostics, project memory, extension registry, AI conversations/provider settings, and deleted-entry backups | Profile-local JSON/JSONL or directories under Electron `userData`; provider credentials use Electron `safeStorage` | Desktop main-process state; not centralized. |
| Workspace source files and project configuration | Files in the user-selected workspace on local disk | Not a database. The app scopes normal workspace file IPC to the selected root; code execution is not an OS sandbox. |
| AI agent task history | `agent-service.sqlite3` under Electron `userData` | Electron starts the Python service on loopback and supplies an explicit SQLite `ORBIT_AGENT_DATABASE_URL`. Credential-like environment variables are filtered from child processes. |
| Assessment API records in the Electron-launched service | Same local SQLite database | FastAPI routes exist, but the practical dashboard/room flow does not call them; the loopback service is not a shared room server. |
| Neon/Postgres schema | Existing linked Neon project, migrated through Alembic | Contains user/assessment/participant and agent-task schema foundations. The Electron practical catalog, questions, submissions, attempts, and reports do not use these tables. |
| Neon Auth identity and sessions | Neon Managed Auth (`neon_auth` on the linked project branch) | Renderer uses `@neon/auth` for email/password, conditional email-code verification, session checks, and logout. The client manages auth cookies; no app-managed password/token store. Real account flows and session persistence across Electron restarts are not live-verified. |

The migrated SQLAlchemy schema includes `users`, `assessments`, `assessment_participants`, and agent task/message/attempt/event/action tables. It does not include practical courses, examination questions, grader test cases, submissions, attempt history, or performance-report tables. Assessment endpoints can use whichever database the Python service is configured with; Electron currently launches it against per-user SQLite. A separately configured service may use Postgres, but this is not the practical UI's current persistence path.

Neon Auth identity and sessions are separate from Orbit's local practical JSON and from the local SQLite database used by the Python service. Orbit does not provision an application profile or use Neon Auth roles to authorize practical operations. The existing Neon user/assessment tables are not currently connected to the Electron practical flows.

## Boundaries and security

- Electron owns local desktop file access and local JSON persistence. The renderer cannot access the filesystem or database directly.
- The practical UI is not a tenant-aware service. Local JSON data is scoped to the desktop OS profile, not to an authenticated institution/student.
- Hidden tests are withheld from renderer catalog reads but remain in local profile data. The current evaluator runs user code in a child process with a reduced environment, timeout, and output bounds; it is not an OS sandbox.
- `DATABASE_URL` and other credential-like environment variables are excluded from ordinary execution, debugger, terminal, and Python-service child environments. This is defense in depth only; unsandboxed user code may access files available to the desktop user's account.
- The desktop's `NEON_AUTH_BASE_URL` is compiled into the renderer as `VITE_NEON_AUTH_URL`. This URL is configuration, not a database connection credential.
- The packaged renderer uses a loopback HTTP origin so Neon Auth requests include an Origin header; localhost access must be enabled for the Neon Auth branch. `NEON_AUTH_CALLBACK_URL` is not used.

## Proposed practical persistence migration (not approved or executed)

Do not point the desktop renderer directly at Postgres or place a database credential in the desktop app. Before implementing central practical persistence:

1. Decide institution/course ownership, user identity mapping, lecturer/student roles, membership, retention, and deletion rules.
2. Design versioned tables and constraints for institutions, memberships, courses, examinations, questions, starter files, visible/hidden test cases, submissions, attempts, per-test results, and audit events. Keep hidden tests and grading authority server-side.
3. Select and deploy an authenticated server API (for example, extend/host the existing FastAPI service with Neon, or make a separately approved backend choice). The current service is loopback-only when Electron starts it; it is not a remote service.
4. Integrate Neon Auth sign-in/session/token refresh and provision an application profile before enabling authorized API operations. Enforce ownership and participant/host checks on every server request.
5. Define the local JSON import, validation, duplicate handling, backup, user consent, cutover, and rollback procedure. Verify that hidden test data never returns in student-facing responses.
6. Test migrations on a Neon branch with production-like data; use a direct (non-pooled) connection for Alembic. Review backup/recovery, privacy, and operational costs.

### Expected impact

- Practical authoring, room lookup, grading, and reporting would require a deployed, authenticated service and network access; the current offline/local-only behavior would need an explicit fallback or migration policy.
- Existing catalogs and attempts are separate per-user profile files, without central user/tenant IDs. Combining or importing them requires consent, conflict handling, data validation, backup, and a tested rollback; no automatic merge is safe to assume.
- Hidden test cases and grading would move to a trusted server boundary. This changes where student source and results are processed and retained, and introduces service availability, privacy, and operating-cost requirements.
- Identity/session integration and authorization are prerequisites, not consequences of adding tables. A database migration alone would not deliver secure rooms or cross-device workflows.

This document is a proposal only. The current audit did not alter a Neon branch, apply a migration, import local JSON, or change application database routing.
