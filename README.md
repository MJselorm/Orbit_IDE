# Orbit Programming Practicals

Orbit is a desktop programming practical examination and practice environment. It gives students a focused place to read a Practical Question, write code, run it locally, check output, and progressively build towards timed examinations and automated assessment.

## Why Orbit

Programming practicals are best practised in the same kind of environment used to solve them: an editor, a workspace, a compiler/runtime, input and output, and clear instructions in one place. Orbit builds that environment on a capable local desktop editor rather than treating a practical as a quiz attached to a generic IDE.

Orbit is intended for students learning programming, preparing for practical examinations, and completing institution-provided programming exercises. Course authors and institutions are future users of the planned question-management and reporting capabilities.

## Practical workflow

1. Select a course and a Practice Exercise from the practical dashboard.
2. Open a coding workspace and read the Practical Question, requirements, samples, marks, and criteria.
3. Write the solution in Monaco and run it using the installed local runtime.
4. Check output against visible Test Cases.
5. In future releases, submit for Automated Evaluation and receive a Performance Report.

## Implementation status

### Implemented foundations

- Electron desktop editor with React, TypeScript, Vite, and Monaco.
- Workspace files, tabs, save/save-as, search, integrated terminal, Git UI, and a developer output panel.
- Local runtime detection and execution for Python, JavaScript/TypeScript, Java, C, and C++ where their runtimes are installed.
- Practical dashboard starter catalog, course filter, Python starter files, Question panel, visible test fixtures, countdown timer, and autosave during an active practice.
- AI provider and agent-service implementations retained outside the default practical layout.

### Partially implemented

- The practical dashboard uses a small in-app starter catalog and placeholder progress values.
- Visible Test Cases are displayed for manual verification; they are not executed or scored automatically.
- The timer counts down and preserves work through autosave, but does not submit at expiry.
- Language-server support and several existing developer workflows need further end-to-end verification.

### Planned

- Course, examination, and Practical Question authoring with persistent data.
- Isolated visible and hidden Test Case evaluation, scoring, submission confirmation, attempt history, results, and topic-level progress.
- Multi-question Examination Workspaces and configurable/resizable practical panels.

AI chat, the AI sidebar, and autonomous-agent expansion are deliberately deferred. They remain part of Orbit's architecture and codebase, but are not the primary experience and may return later as optional support.

## Architecture

The current application is an Electron main process with a typed preload bridge and a React renderer. Monaco supplies editing; xterm.js and `node-pty` support the terminal. The main process owns workspace file access, local program execution, runtime detection, Git, and credentials. The separate Python/FastAPI service currently supports retained AI task orchestration only.

The Examination Workspace reuses—not replaces—the existing editor, workspace, terminal, execution, and output infrastructure. Proposed persistence, evaluation, submission, and reporting services are documented as proposals only. See [ARCHITECTURE.md](./ARCHITECTURE.md) and [practical roadmap](./TODO.md).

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
npm run build
npm run test:workspace
npm run test:git
npm run test:debug
npm run test:ai
```

The AI service has its own verified commands in [its README](./apps/ai-service/README.md). Copy the repository `.env.example` to an ignored `.env` only when configuring optional OpenRouter access; never commit credentials.

## Roadmap and contribution

M7 — Programming Practical Examination Environment is the active product milestone. It prioritises the dashboard, Examination Workspace, question/test management, evaluation, submission, examination sessions, and results before further AI investment. See [TODO.md](./TODO.md).

Contributors should preserve the Electron main/renderer boundary, reuse existing execution infrastructure, keep implementation claims evidence-based, and update documentation with verified behavior. Read [CONTRIBUTING.md](./CONTRIBUTING.md) and the focused desktop [README](./apps/ide/extensions/development-tools/README.md) before changing code.
