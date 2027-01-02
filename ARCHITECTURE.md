# Orbit Architecture

## Product boundary

Orbit's core product is a desktop Programming Practical examination and practice environment. The intended path is: practical dashboard → Examination Workspace → code execution → Test Case evaluation → submission and Performance Report. The local prototype implements these steps per question, but not as a centralized or secure examination service.

AI capabilities remain a separate, secondary subsystem. The default desktop layout does not mount the AI sidebar. Existing provider integrations, task persistence, and agent UI/service code are retained, but new AI/agent work is deferred until the practical experience is implemented and stabilised.

## Confirmed current architecture

```text
React renderer
  ├─ Practical Dashboard and Examination Workspace
  ├─ Monaco editor, question panel, client-side timer, output/terminal panels
  └─ typed preload API
         │
Electron main process
  ├─ workspace files and dialogs
  ├─ runtime detection, ordinary local execution, and Python grading
  ├─ terminal (node-pty/xterm.js), Git, debug, and credential ownership
  └─ profile-local JSON catalog, attempts, and application state

Python/FastAPI AI service (secondary)
  └─ retained agent-task/assessment APIs and profile-local SQLite state

Neon Auth / Neon Postgres
  └─ sign-up client and migrated schema foundations; not connected to practical catalog/submission UI
```

The running desktop implementation is Electron, React, TypeScript, Vite, Monaco, xterm.js, and `node-pty`. The renderer has no direct filesystem or process access; the main process validates IPC and scopes workspace file operations. Ordinary code execution and Python practical grading still run with the desktop user's OS privileges; neither is a security sandbox. Details are in [the desktop README](./apps/ide/extensions/development-tools/README.md).

## Practical examination architecture

### Implemented and reused

- **Desktop shell and layout:** Electron main process, React renderer, resizable editor/developer panels, and typed preload bridge.
- **Practical Dashboard:** default Welcome view with a starter catalog, course filtering, and workspace entry points.
- **Local catalog:** bundled/imported and locally authored courses, exams, Python questions, starter files, and visible/hidden test cases. `practical-catalog.json` is stored under Electron `userData`; hidden tests are omitted from renderer catalog reads.
- **Evaluation:** visible test evaluation and hidden evaluation on submission use a separate Python evaluator with temporary working files, reduced environment, a timeout, and output bounds. This is not OS-level process isolation.
- **Submission/reporting:** confirmation and time-expiry paths create per-question local attempts and computed reports in `practical-attempts.json`.
- **Room UX:** ID/code lookup is local catalog matching. Password text is only checked for non-emptiness; there is no authenticated remote join.
- **Timer:** client-side and based on the first question's duration when a room starts, not the exam-level duration shown in the catalog.
- **Execution:** ordinary multi-language execution remains separate from Python-only grading; see supported runtimes in the [desktop README](./apps/ide/extensions/development-tools/README.md).

### Centralized work; not implemented

- The practical UI does not call the FastAPI assessment routes or write practical catalog, test cases, attempts, or reports to Neon/Postgres.
- No account sign-in/session lifecycle, app profile provisioning, lecturer/student authorization, cross-device room, server-authoritative timer, or secure grading sandbox is complete.
- The latest Electron launch produced a blank renderer and an out-of-memory diagnostic. The current desktop UI workflow is not verified; see [E2E_TEST_REPORT.md](./E2E_TEST_REPORT.md).

Any future centralization requires an explicit tenancy/ownership and authorization design, server-side hidden-test evaluation, versioned migrations, local JSON import/backup/rollback planning, and user approval. See [database architecture](./docs/architecture/database.md); no database schema or data was changed during this audit.

## Secondary AI architecture

The Python service and Electron-side AI components use authenticated local communication, provider adapters, task lifecycle state, explicit action review, and local persistence. They must not receive ambient filesystem or shell authority. Agent-policy, trust, autonomy, remote execution, extension runtime, and collaboration documents remain useful technical records, but they are deferred work rather than the active product roadmap. See [AI agent architecture](./docs/architecture/ai-agent.md), [model providers](./docs/architecture/model-provider.md), and [ADR 0007](./docs/decisions/0007-workspace-trust-and-autonomy-policy.md).

## Historical and proposed architecture

Some documents describe a future Code - OSS/workbench, remote-environment, and open-core direction. They are proposals, not descriptions of the current Electron/React application. Preserve them for decision context and do not treat them as implementation commitments. [Advanced IDE Architecture](./docs/ADVANCED_IDE_ARCHITECTURE.md) records the implementation audit and outstanding boundaries.

## Engineering constraints

- Reuse Monaco, Electron, terminal, workspace, and local execution infrastructure for practicals; do not create a separate app or editor.
- Keep Electron main/renderer responsibilities separated and IPC scoped and validated.
- Label local automated evaluation, submission, and reporting as a prototype; distinguish code/test evidence from live desktop acceptance and secure deployment.
- Keep AI optional, preserved, and clearly labelled as deferred—not removed.
- Treat historical ADRs as immutable records; create a new decision record for future architecture changes rather than rewriting history.
