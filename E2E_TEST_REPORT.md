# Orbit Release Readiness — Latest Audit

**Date:** 2026-12-25  
**Environment:** Windows  
**Status:** **NOT RELEASE-READY**

This entry supersedes the older live-pass statements below for the latest code state. Those entries are retained as historical evidence and do not establish that the current renderer starts successfully.

## Latest automated results

| Check | Result |
|---|---|
| `npm run typecheck` | PASS — complete TypeScript check after the email auth/session integration. |
| `npm test` | PASS — 105/105 desktop Node tests, including the new mocked auth workflow tests. |
| `npm run test:security` | PASS — 3/3 credential-filtering and navigation tests. |
| `npm run build` | PASS — production renderer built; large-chunk warnings remain (`index` 866.57 kB, Monaco view 4,101.88 kB, TypeScript worker 6,963.02 kB). |
| `uv run pytest -q --basetemp=.pytest-tmp` | PASS — 25 service tests; 3 dependency/configuration deprecation warnings. |
| `uv run ruff check app tests` | FAIL — 111 existing service-tree lint findings from the pre-change baseline; no Python files were changed in this audit. |

## Current desktop observation

The previously documented `npm start` run created an Orbit Electron window, but its renderer was blank; the accessibility tree showed no rendered controls and diagnostics recorded a renderer exit with reason `oom`. The cause is not established. During this continuation, an attempt to open a fresh VS Code terminal for the documented launch was interrupted by active user input. The interruption was respected, so the rebuilt app was not relaunched.

**No current dashboard, editor, execution panel, timer, submission dialog, or authentication UI workflow is marked live-verified.** The earlier 2026-12-13 live report below remains historical only. Retest the rebuilt application after a clean, resource-stable start and with the user available to permit the UI interaction.

## Practical workflow findings

- Catalog authoring/import, question/test data, grading, submission, attempt recording, and report computation exist as a **local prototype** and have automated tests. Catalog and attempts use profile-local JSON.
- The evaluator is Python-only, uses a temporary process, reduced environment, a 3-second timeout and output limits, but is **not an OS-level sandbox**. Ordinary execution supports Python, JS, TypeScript/TSX (project-local runner required), Java, C, and C++ when installed; this does not imply grading support for those languages.
- Room lookup checks local exam IDs/codes. Password-required rooms only require non-empty input; the value is not verified. No practical room join uses the assessment API or Neon/Postgres.
- Timer expiry can submit locally, but room timing starts from the first question's duration rather than the displayed exam total; timing is client-side.
- Neon email/password sign-in and account creation, conditional OTP verification, session gating/restoration, and logout are implemented and covered by mocked tests. Real Neon account flows, email delivery, and session persistence across an Electron restart are unverified. App-profile provisioning and role authorization are incomplete. Social OAuth is deferred because Better Auth's documented Electron plugin requires custom server configuration unavailable in Neon Managed Auth.
- Profile-local SQLite is used by the Electron-launched AI service. The existing migrated Neon schema is not the practical catalog/submission store; no schema changes or data migration were made in this audit.

## Build-size assessment

`npm run build` completed without the former Vite `__dirname` config warning after switching the config path to `import.meta.url`. The remaining chunk advisory is caused by:

| Asset | Raw size | Gzip |
|---|---:|---:|
| Initial `index` JavaScript | 853.61 kB | 237.32 kB |
| Lazy `MonacoEditorView` JavaScript | 4,101.88 kB | 1,048.22 kB |
| TypeScript worker (separate asset) | 6,963.02 kB | Not reported by this build output |

`App.tsx` already lazy-loads Monaco and the Assistant panel, and Vite emits Monaco workers separately. Keep those boundaries; do not split Monaco's internal workers manually or merely raise the warning threshold. A safe next optimization is to profile cold-start memory and consider lazy-loading non-editor practical/auth surfaces, then test editor startup, TypeScript features, worker loading, and packaged paths. The observed OOM is not attributed to bundle size without a reproduction.

## Changes in this audit

- Neon Auth now supports email sign-in/sign-up, optional OTP verification, session restoration/revalidation, logout, and Home gating; error messages have safe fallbacks.
- The obsolete Supabase-shaped session IPC was removed; the Neon SDK manages its own auth cookies.
- Updated auth/database architecture, environment setup, test-plan, TODO, README, and ADR documentation. No Neon settings, schema, or data were changed.
- A shared child-environment filter removes credential-like variables from ordinary execution, the Node debuggee, terminal shells, the Python agent service, and approved agent commands. This is defense in depth, not sandboxing.
- Vite config path resolution now uses `fileURLToPath(import.meta.url)`; `.env.example` now uses the actual `NEON_AUTH_BASE_URL` input mapped by Vite.
- Root/desktop architecture, database, TODO, and test documentation now distinguish local implementation, incomplete integrations, and unverified desktop behavior.

---

# Orbit Electron IDE — Runtime and Debugger Verification

**Date:** 2026-12-13  
**Environment:** Windows 11  
**App:** `apps/ide/extensions/development-tools`  
**Workspace:** `%TEMP%\ide-e2e-sandbox`  
**Initial Git commit:** `082a74d Add isolated E2E fixtures`

## Result Summary

- **Electron runtime:** PASS. Launched with the package `start` script; an Orbit BrowserWindow appeared and loaded the React renderer.
- **Preload/IPC:** PASS for exercised operations. Opening the sandbox through the native folder picker populated the workspace tree and recent-project entry; the runtime detector returned installed runtimes.
- **Live editor and execution:** PASS, partial. Opened sandbox files and ran `Sample.java`; Output showed `java-ok` and exit code 0.
- **Debugger:** PASS. Breakpoint, stack, locals, expression evaluation, step-over, continue, natural termination, and explicit termination are covered by passing adapter tests.
- **Workspace tests:** PASS — 4/4.
- **Git service tests:** PASS — 3/3.
- **TypeScript check:** PASS.
- **Production build:** PASS.
- **Integrated terminal and live Git-panel workflows:** NOT VERIFIED. Computer Use actions were interrupted by detected user input; no workaround was used.

## Electron Startup Diagnosis

### Launch path

- `package.json` declares `"main": "main.js"` and `"start": "electron ."`.
- `npm start` was run with the app directory as the working directory.
- Electron resolved from `node_modules\electron\dist\electron.exe` (installed package version 39.8.10).
- `main.js` creates a `BrowserWindow` with the app-local `preload.cjs`, `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`.
- Production renderer output exists at `dist\index.html`; the main process selects `loadFile(dist/index.html)` when no Vite development URL is configured.

### Observed result

The project start command created an Electron main process and renderer process. The Orbit window appeared with the Welcome screen. Its accessibility tree exposed the expected workbench, editor, developer panel, AI panel, and status bar. A screenshot showed the rendered UI. Opening the isolated workspace displayed its real disk files and recent-project entry. Runtime detection displayed `python, node, npm, tsc, java, javac, gcc, g++`.

The earlier report's “no window/process” result was a **false negative**, not a confirmed application startup failure: the first shortcut-based check queried the window inventory before a targetable window was ready, then concluded no process existed. Later process inspection found the original Electron app and its renderer, and a fresh `npm start` launch was directly verified live. No package, main-process, preload, BrowserWindow, or renderer-path change was needed.

No persistent diagnostic logging was added. `node-pty` also loaded under the installed system Node runtime. Actual terminal creation/output remains unverified.

## Live Checks

| Check | Result | Evidence |
|---|---|---|
| Electron BrowserWindow created | PASS | Window titled `Orbit — AI-native IDE` observed in Computer Use |
| React renderer loaded | PASS | Welcome/workbench DOM and screenshot observed |
| Preload bridge and IPC | PASS (exercised calls) | Native folder picker opened sandbox; workspace tree/recent entry updated |
| Workspace file tree | PASS | Real sandbox TypeScript, JavaScript, Python, Java, C, and C++ files shown |
| Open editor files | PASS | `sample.js` and `Sample.java` appeared as active tabs |
| Run a real program | PASS | Output showed `Running Sample.java`, `java-ok`, `[completed: exit code 0 in 2.05s]` |
| Terminal tab and PTY output | NOT VERIFIED | UI actions were interrupted by detected user input |
| Live Git panel/diff/commit/push | NOT VERIFIED | UI actions were interrupted before Source Control workflow |
| Debugger breakpoint in UI | NOT VERIFIED LIVE | Debugger protocol behavior verified in focused adapter tests; no UI breakpoint session completed |

During live work, attempts to continue UI actions were interrupted because Computer Use detected active user input. The interruption was respected; terminal and Git-panel workflows could not be attempted after that. No screenshot is attached as a separate file; the screenshot and accessibility observations were captured in the live session. Java compilation left `Sample.class` untracked in the temporary sandbox.

## Debugger Root Cause and Fix

### Breakpoint timeout

The adapter launches Node with `--inspect-brk`. Node reports the inspector endpoint and initially pauses with reason `Break on start`. The adapter's `Runtime.enable` / `Debugger.enable` commands complete before this initial pause is delivered. The original `configurationDone` sent `Debugger.resume` immediately; on this Node version it could fail with “Can only perform operation while paused,” leaving the debuggee waiting before loading the script and resolving the breakpoint.

### Process termination timeout

After the final continue, Node emitted `Runtime.executionContextDestroyed` for its default execution context, but the open Inspector WebSocket kept the process alive. Consequently no child-process exit occurred and the DAP `terminated` event never arrived.

### Changes

In `node-debug-adapter.cjs`:

- `configurationDone` now uses `Runtime.runIfWaitingForDebugger`, awaits the actual initial `Debugger.paused` event, and resumes only the initial “Break on start” pause. This is event-driven; no arbitrary delay was added.
- The adapter closes the Inspector WebSocket when Node destroys its default execution context, allowing the child to exit and the existing exit handler to emit `terminated`.
- An explicit DAP `terminate` now reports `terminated` when the child exits, rather than suppressing the event because the adapter was marked closed.

In `node-debug-adapter.test.cjs`:

- Kept the existing breakpoint/stepping/stack/scope/variables/evaluate assertions intact.
- Added a test that starts a long-running debuggee, sends DAP `terminate`, and asserts a `terminated` event and child exit callback.

## Regression Test Results

Run from `apps/ide/extensions/development-tools`:

| Command | Result |
|---|---|
| `npm run typecheck` | PASS |
| `npm run test:workspace` | PASS — 4/4 |
| `npm run test:git` | PASS — 3/3 |
| `npm run test:debug` | PASS — 2/2 |
| `npm run build` | PASS |
| `npm start` | PASS — live Electron window and renderer verified |

The Vite build reports its existing large-chunk advisory; it completed successfully.

## Remaining Live Verification

The app's startup, renderer, workspace-open path, runtime detection, and Java execution were observed live. Full end-to-end coverage is still incomplete: terminal/PTy interaction, Git UI operations, and a debugger session driven through the app UI were not completed because user-input interruptions prevented further Computer Use actions. Those items remain **NOT VERIFIED**, not passed.

## M1 — Integrated Developer Experience QA (2026-12-13 19:45 UTC)

This follow-up attempted the remaining terminal, Git UI, and debugger UI checks using the isolated workspace `%TEMP%\ide-e2e-sandbox`.

| Check | Result | Evidence |
|---|---|---|
| Launch app for this follow-up | NOT AVAILABLE | `cua.startApp` returned a background launch result but no ready window; subsequent `cua.listWindows()` snapshots contained no Orbit window |
| PTY terminal creation, shell prompt, commands, stdout/stderr, exit status, resize, close | NOT VERIFIED | No live app window was available to drive |
| Git Source Control status and branch display | NOT VERIFIED | No live app window was available to drive |
| Git file diff, stage, unstage, commit | NOT VERIFIED | No live app window was available to drive |
| Debugger UI launch, breakpoint, variables, expression, step, continue, termination | NOT VERIFIED | No live app window was available to drive |
| Isolated workspace integrity | PASS | Repository remains on `main` tracking `origin/main`; only the previously generated untracked `Sample.class` is present |

PowerShell process inspection after the attempted launch found no Electron process using the isolated profile. No further launch attempt was made because the Computer Use launch tool explicitly reported the launch as already performed and instructed not to call it again. The earlier live `npm start` verification remains valid, but it does not count as verification of these three UI workflows.

**M1 follow-up outcome:** terminal, Git panel, and debugger UI remain **NOT VERIFIED**. No feature is marked passed based only on service tests.
