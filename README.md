# Orbit Programming Practicals

Orbit is a desktop programming practical examination and practice environment. It gives students a focused place to read a Practical Question, write code, run it locally, check output, and progressively build towards timed examinations and automated assessment.

## Why Orbit

Programming practicals are best practised in the same kind of environment used to solve them: an editor, a workspace, a compiler/runtime, input and output, and clear instructions in one place. Orbit builds that environment on a capable local desktop editor rather than treating a practical as a quiz attached to a generic IDE.

Orbit is intended for students learning programming, preparing for practical examinations, and completing institution-provided programming exercises. Course authors and institutions are future users of the planned question-management and reporting capabilities.

## Practical workflow (current local prototype)

1. Browse the bundled or imported local course and examination catalog.
2. Create a local course/exam/question or open a question's starter workspace.
3. Edit and run code with the installed local toolchain.
4. Evaluate visible test cases, then confirm submission to run hidden cases and record a score, attempt, and report locally.

Catalogs and attempts are stored as JSON in the current OS user's Electron profile. These workflows are not connected to centralized practical-exam persistence. Room lookup matches local exam IDs/codes; a non-empty password is required for flagged rooms, but it is not verified. Exam timing is client-side, and the current timer starts from the first question's duration rather than the exam's displayed total duration.

## Implementation and release status

- **Implemented in code:** Electron/React/TypeScript desktop editor; workspace and terminal; local execution for Python, JavaScript, TypeScript/TSX, Java, C, and C++; local practical catalog authoring/import; Python-only visible/hidden test grading; local submission/attempt/report recording.
- **Important limits:** practical grading is not an OS sandbox; room joining/password checks are not server-backed; Neon email sign-in/sign-up, session restoration, and logout are implemented but not live-verified against the service; roles and practical-flow authorization are not integrated; practical data is not shared between users or devices.
- **Live desktop status:** the latest completed `npm start` observation created an Electron window, but its renderer was blank and diagnostics recorded an out-of-memory renderer exit. A fresh launch was not completed in this continuation because active user input interrupted the UI workflow. Dashboard/editor/execution/practical/auth UI workflows therefore remain unverified. See [the current E2E report](./E2E_TEST_REPORT.md).
- **Release decision:** not release-ready until renderer startup is stable and the actual desktop workflows and execution-security requirements are verified.

AI chat, the AI sidebar, and autonomous-agent expansion remain secondary capabilities. The default layout hides the AI sidebar; the existing implementations are retained.

## Architecture

The current application is an Electron main process with a typed preload bridge and a React renderer. Monaco supplies editing; xterm.js and `node-pty` support the terminal. Practical catalogs and attempts use profile-local JSON. The separate Python/FastAPI service uses profile-local SQLite when launched by Electron. Neon/Postgres migrations and Neon Auth configuration exist, but the practical UI does not use Neon for courses, questions, submissions, or reports. See [ARCHITECTURE.md](./ARCHITECTURE.md) and [database architecture](./docs/architecture/database.md).

## Repository layout

- `apps/ide/extensions/development-tools/` — current Electron/React desktop editor and practical UI.
- `apps/ai-service/` — retained Python/FastAPI AI task service.
- `apps/ide/extensions/` — future/separate extension boundaries and documentation.
- `packages/` — shared contracts and planned reusable agent/gateway components.
- `docs/` — product, architecture, technical, decision, security, and historical planning records.
- `infrastructure/`, `scripts/`, `setup/`, `development/`, `build/` — infrastructure and workflow documentation.

## Run the desktop editor

From `apps/ide/extensions/development-tools`:

```powershell
npm install
npm run build
npm start
```

Useful checks in the same directory:

```powershell
npm run typecheck
npm test
npm run build
```

`npm start` launches Electron against the production-built `dist/index.html`; `npm run dev` alone starts only Vite. See the [desktop README](./apps/ide/extensions/development-tools/README.md) for the supported two-terminal development workflow. The AI service has its own commands in [its README](./apps/ai-service/README.md). Copy `.env.example` to an ignored root `.env` only when configuring optional services; never commit credentials. Electron filters credential-like environment variables from spawned programs, but ordinary code execution is not sandboxed and code can still access files available to the desktop user's account.

## Roadmap and contribution

M7 — Programming Practical Examination Environment remains active and incomplete. Local authoring, Python grading, and local reports exist, but centralized persistence, server-authoritative room handling, role-based authorization, execution isolation, and live desktop acceptance remain release blockers. Core Neon email authentication is implemented but still needs live verification. See [TODO.md](./TODO.md).

Contributors should preserve the Electron main/renderer boundary, reuse existing execution infrastructure, keep implementation claims evidence-based, and update documentation with verified behavior. Read [CONTRIBUTING.md](./CONTRIBUTING.md) and the focused desktop [README](./apps/ide/extensions/development-tools/README.md) before changing code.
# Authentication and assessment foundation

Orbit uses a self-managed Better Auth service on the `orbitauth` Neon Function for email/password sign-in, account creation, and six-digit email verification. The Electron main process owns the client and session; the renderer receives only sanitized user data. Social sign-in is not enabled. The editor remains available while signed out, but running code, opening a terminal, debugging, and practical tests require a valid session. Existing Neon Managed Auth data remains untouched, but Orbit uses a separate `orbit_auth` schema, so existing users must register again. Real registration, email delivery, and session persistence across Electron restarts have not been verified. Roles and app-user provisioning are not implemented. See the [authentication architecture](./docs/architecture/authentication.md).

Set `BETTER_AUTH_URL` in the repository-root `.env` to the deployed `orbitauth` Function URL with `/api/auth`; the Function also needs `BETTER_AUTH_SECRET`, `SMTP_URL`, and `SMTP_FROM`. Neon supplies `DATABASE_URL` to the Function. Use `neon functions get orbitauth` to retrieve the Function URL. FastAPI assessment endpoints and a migrated Neon schema exist, but the desktop practical-room UI does not call those endpoints. See [database architecture](./docs/architecture/database.md) before proposing persistence changes; this stabilization work does not migrate data or alter the database schema.

