# Advanced IDE Test Plan

> **Release-readiness context.** The M7 practical workflow now has local implementation and automated coverage, but remains unverified in the current Electron renderer and is not a centralized or secure examination service. The checks below distinguish code/tests from actual desktop acceptance.

## Test strategy

Use focused unit tests for protocol and policy helpers, integration tests with controllable fake processes/services, and Electron end-to-end checks for user-visible workflows. Real provider calls, remote hosts, and container engines are opt-in integration environments; do not make the default test suite depend on credentials or network access.

The presence of a control is not acceptance evidence. Verify persisted state, actual editor behavior, process lifecycle, error reporting, and workspace boundaries.

## M7 practical acceptance and current status

Run the desktop checks from `apps/ide/extensions/development-tools`: `npm run typecheck`, `npm test`, and `npm run build`. Run the service suite from `apps/ai-service`: `uv run pytest -q`. These automated checks do not replace the Electron acceptance cases below.

| Workflow | Code/automated evidence | Live desktop status / known limitation |
|---|---|---|
| Catalog, question builder, JSON import | Local catalog normalization, hidden-test preservation, and renderer sanitization have focused tests. | Not live-verified in the latest run; catalog is local to one Electron profile. |
| Editor, starter files, ordinary execution | Existing workspace/runtime/debug tests cover process-facing helpers. | Not live-verified in the latest run. Ordinary execution supports Python, JS, TS/TSX (project-local runner required), Java, C, and C++ when installed. |
| Practical grading | Python-only evaluator tests cover visible/hidden grading, output/timeout limits, and environment reduction. | Not an OS-level sandbox; do not treat it as safe for hostile code. Other ordinary execution languages are not grading languages. |
| Room join/password | Local room lookup is implemented in the dashboard code. | It matches local IDs/codes; password is only checked for non-empty text, not verified. No network room join. |
| Timer/submission | Attempt persistence and report computation have focused tests; submission triggers all tests and timer expiry calls the same local path. | Client-side, per-question timing; starting a room uses the first question duration, not the exam-level total. No server-authoritative timing. |
| Reports | Local report aggregation is covered by unit tests. | Reads local attempt JSON only; no institution-wide reports. |
| Authentication | Mocked `auth-workflows.test.cjs` covers email registration/login success, failed login, verification, signed-out/authenticated session gating, restoration, and logout. Typecheck validates the renderer integration. | Verify signed-out users can edit/save files while execution, terminal creation, debugging, and practical evaluation/submission prompt for sign-in and are rejected by main-process IPC. Live sign-up/login/email delivery and cookie persistence across an Electron restart remain unverified. App-user provisioning and role authorization are not implemented. Social OAuth is not configured. |
| Electron startup and visible UI | Documented launch command is `npm start` after `npm run build`. | Latest launch created a window but the renderer was blank and diagnostics reported an out-of-memory exit. Dashboard, editor, execution panel, timer, submission dialogs, and auth UI were not verified in that run. See `E2E_TEST_REPORT.md`. |

For the eventual live acceptance run, verify: cold start and renderer load; open a workspace; edit/save a starter file; ordinary execution and stdin; visible grading; hidden-case submission; time expiry; attempt/report persistence across restart; room lookup and invalid/valid password behavior; email registration/sign-in/verification; Home navigation after authentication; logout; and session restoration after restarting Electron. Record each step separately and do not promote a handler/test to a live PASS.

## Track acceptance tests

### 1. Language Server Protocol

- Parse one frame delivered in arbitrary header/body chunks and multiple frames coalesced into one chunk.
- Encode non-ASCII JSON with the correct UTF-8 byte `Content-Length`.
- Reject missing, duplicate, nonnumeric, zero, oversized, and truncated lengths; reject malformed JSON and over-limit headers/messages with an explicit error.
- Correlate requests and responses, handle notifications and cancellation, and reject pending requests on process exit.
- Synchronize versioned document open/change/save/close without feedback loops; discard stale diagnostics.
- Confirm language features, marker cleanup, server crash reporting, bounded restart, and workspace-close disposal using a fake server.
- Verify a workspace configuration cannot silently launch a command and a server cannot access another workspace through the client.
- In Electron, open TypeScript and Python files and verify genuine completion, hover, definitions, references, rename, diagnostics, approval denial, restart, and workspace-switch cleanup through the Monaco UI.

Current automated evidence covers framing, manager behavior, configuration, and real TypeScript Language Server/Pyright requests. It does not yet verify the full Electron renderer-to-server workflow; keep Track 1 in progress until the final bullet passes.

### 2. Inline AI editing

- Prompt from a cursor and a selection; verify only the explicitly selected context is sent.
- Stream a proposal without mutating the document; accept, reject, and cancel.
- Change the source during generation and verify stale output cannot overwrite it.
- Test provider failure, malformed proposals, large output, and missing credentials without success-shaped fallbacks.

### 3. Multibuffer editing

- Combine ranges from multiple files and navigate each segment to its exact source range.
- Preserve source edits, dirty state, diagnostics, breakpoints, and tab identities.
- Test deleted/renamed sources, overlapping edits, read-only segments, save/reopen, and conflicting concurrent changes.

### 4. Project semantic navigation and search

- Search supported languages across workspace boundaries and ignored/generated files.
- Verify index update/delete/rename behavior, restart rebuild, cancellation, and large workspace limits.
- Confirm no source is transmitted to an AI provider unless explicitly requested.

### 5. Agentic coding workflows

- Exercise planning, approved file proposal, review, apply, rollback, cancellation, restart, and uncertain provider outcomes.
- Attempt unauthorized file, shell, network, and cross-workspace actions; verify fail-closed authorization and audit events.
- Verify task and provider credentials remain within their existing ownership boundaries.

### 6. Tasks and testing

- Discover, run, cancel, and report a project task with working directory, output, exit code, and duration.
- Test missing runtimes, malformed task configuration, concurrent runs, process exit, and workspace closure.
- Verify test results are structured and navigation maps to the correct source location.

### 7. Debugging

- Preserve existing JavaScript DAP behavior; test adapter startup failure, disconnect, cancellation, and cleanup.
- Verify additional adapters are explicit and cannot execute from untrusted configuration without approval.
- Confirm breakpoint paths and source locations remain correct through rename and workspace changes.

### 8. Git and worktrees

- Test status, diff, stage, commit, branch, pull/push errors, and remote authentication failures.
- Create/switch/remove worktrees without losing dirty buffers or crossing the repository boundary.
- Confirm conflict and destructive actions require explicit confirmation and report partial failures.

### 9. Extension ecosystem

- Validate manifests, versions, API compatibility, permissions, install/remove, revocation, and failure cleanup.
- Verify extension code cannot access undeclared capabilities, secrets, arbitrary files, or main-process APIs.
- Test resource limits and isolation failures before allowing executable extensions.

### 10. Remote development

- Test peer authentication, workspace binding, transport interruption, reconnect, cancellation, and authorization on remote operations.
- Reject mismatched identity/workspace, expired credentials, malformed/oversized messages, and unauthorized capabilities.
- Verify remote terminal and file operations are not presented as local operations.

### 11. Dev Containers

- Validate supported configuration/image inputs and lifecycle states.
- Test container creation/start/stop/failure, workspace mount scoping, terminal/task execution, and cleanup.
- Verify image/build operations require the approved policy and container termination leaves no unmanaged processes.

## Regression and release gates

- Run the existing package typecheck, production build, and focused workspace, Git, debug, AI, extension, security, and recovery suites after related changes.
- Retain regression coverage for standalone files, ordinary editor tabs, terminal PTY sessions, first-push upstream behavior, and approved AI file proposals.
- Exercise keyboard-only navigation, screen-reader labels, light/dark themes, resizing, and panel collapse in Electron.
- Test on the supported Windows environment; expand platform coverage only after platform support is explicitly selected.
- Do not declare a track complete until its acceptance cases pass and its security, architecture, and user documentation are updated.
