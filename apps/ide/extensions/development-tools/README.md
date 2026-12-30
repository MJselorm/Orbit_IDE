# Orbit Desktop Editor

Orbit is an Electron desktop editor built with React, TypeScript, Vite, and Monaco. It starts without a workspace; choose a folder to browse and edit real files.

## Run

From this directory:

```powershell
npm install
npm run typecheck
npm test
npm run build
npm start
```

`npm run dev` starts Vite only; it does not launch Electron. For a development renderer, run `npm run dev -- --host 127.0.0.1 --strictPort` in one PowerShell window, then in a second window set `$env:VITE_DEV_SERVER_URL = "http://127.0.0.1:5173"` and run `npm start`. To exercise the built renderer, run `npm run build` followed by `npm start`. Do not launch Electron through an alternate executable path.

`npm test` runs the complete desktop Node test suite. Focused commands:

- `npm run test:workspace` — focused file-access tests.
- `npm run test:git` — focused Git integration tests.
- `npm run test:debug` — focused Node.js debug adapter tests.
- `npm run test:ai` — AI service, provider adapter, and Markdown parser tests.
- `npm run test:recovery` — atomic workspace-state persistence.
- `npm run test:security` — renderer navigation and child-process credential filtering.

The latest live launch attempt created an Electron window but did not render the UI; the renderer exited with an out-of-memory diagnostic. Automated checks do not substitute for a successful live desktop workflow. See the dated [E2E report](../../../../E2E_TEST_REPORT.md). The current package scripts build and launch the app locally; they do not create a signed installer or production distribution.

## File operations

Use the Explorer toolbar to open a workspace folder, open an individual file, or create a file or folder. Right-click a tree entry to rename or delete it. Edit with Monaco and save with `Ctrl+S`; `Ctrl+Shift+S` opens Save As. Closing a dirty tab, deleting dirty files, switching workspaces, or closing the app warns before discarding changes.

Filesystem access is limited to the folder explicitly selected in the desktop app. The Explorer omits `.git`, `node_modules`, and `.venv` directories, does not follow symbolic links, and opens UTF-8 text files up to 5 MB. File operations outside the selected workspace are rejected. Save As is also scoped to that workspace.

## Integrated terminal

The Developer Panel runs real project shells through `node-pty` and renders them with xterm.js. Open the panel and choose **Terminal** to create independent terminal tabs; input, resize events, output, and exit status are connected to the underlying process. Use the folder button to choose the working directory for subsequently created terminals. For safety, terminal directories must remain inside the open workspace. Closing a tab, changing or closing the workspace, closing the desktop window, or a process exit cleans up its terminal session. The terminal follows the editor's light/dark theme.

## Git source control

Open the **Source Control** view to detect the current Git repository and branch, inspect staged and unstaged diffs, stage or unstage individual files or all changes, and create commits. The view also supports creating and switching branches, fast-forward-only pulls, pushes, and recent commit history. Git operations use the installed `git` executable and the repository's configured remotes and credentials. Switching branches asks before discarding unsaved editor buffers; the workspace is refreshed after the switch.

## Code execution

Use **Run: Run Active File** in the command palette or `Ctrl+F5` to execute the active workspace file; output and errors stream to the Developer Panel's **Output** view. The output toolbar supports rerunning, copying, clearing, and stopping a run. While a program is running, use the input box to send it newline-terminated standard input. Completed runs report their exit status and duration. `F5` starts the existing JavaScript debugger and `Shift+F5` stops the active run. Ordinary execution supports `.py`, `.js`/`.mjs`/`.cjs`, `.ts`/`.tsx`, `.java`, `.c`, and common C++ file types when the corresponding runtime/compiler is on `PATH`; TypeScript additionally requires a project-local `tsx` or `ts-node`. This runtime list is separate from grading support: practical grading is Python-only. Java files are compiled and launched; C/C++ files are compiled to a temporary executable that is removed after the run. Runs are stopped on workspace changes, workspace close, and app shutdown. On Windows, stopping a run terminates the spawned process tree. Credential-like environment variables are filtered from ordinary runs, debugger children, and terminal shells. This is defense in depth, not a sandbox: code still runs with the desktop user's OS permissions and may read files available to that account.

## Programming practicals

The default Welcome tab exposes a practical dashboard backed by a bundled/importable catalog saved as `practical-catalog.json` in Electron's per-user data directory. The builder can create local courses, exams, Python questions, starter files, and visible/hidden cases. Opening a question creates or reopens its workspace files; edits autosave while active. Visible cases can be evaluated manually; confirmed or time-expired submission evaluates hidden cases, records a per-question attempt, and computes local reports in `practical-attempts.json`.

This is a local prototype, not a secure or networked examination system:

- Room lookup matches the local exam ID/code only. For password-marked rooms, the UI requires non-empty text but does not compare or authenticate the password; it explicitly describes verification as future work.
- The displayed exam duration is not passed into the timer. A room starts with the first question's duration; navigation preserves that countdown.
- Attempts and reports are stored per local Orbit account. The room, submission, and report flows do not call the FastAPI assessment endpoints.
- Automated grading executes Python only. It uses a temporary directory, reduced environment, a 3-second timeout, and output limits; it is not an OS-level sandbox. Do not run untrusted code in a profile/workspace containing secrets.
- The grading, timer, submission, and reports are implemented in code and covered by focused tests, but the latest Electron renderer failure prevented live UI verification.

The practical flow reuses `MonacoEditorView`, workspace file APIs through `orbitBridge`, ordinary runtime detection/execution, and the `DeveloperPanel` Output/Terminal views. Practical grading is a separate Python-only evaluator and must not be conflated with ordinary multi-language execution.

## Authentication and access

Guests can use the editor, projects, files, terminal, code execution, debugging, and notebooks without an account. Practice features require a Supabase account. Catalog authoring and imports require the `lecturer` or `administrator` profile role. These rules are checked in both the renderer and Electron main-process IPC; practical attempts are stored separately per signed-in local account.

The Electron main process owns the Supabase client. Configure `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in `auth/.env`; never use `SUPABASE_SECRET_KEY` in the IDE. Google OAuth uses PKCE in the main process and returns to Orbit through `com.mjselorm.orbit://auth/callback`. On Linux, Orbit registers that URI with a per-user desktop entry and `xdg-mime` when the app starts. Sessions are encrypted and persisted when Electron can use an operating-system keyring. Without one, sessions stay in memory for the current run, and the sign-in panel warns that they will not survive an app restart; no token is written as plaintext.

In Supabase Authentication > Providers, enable Google and add the Google OAuth client ID and secret there. In Google Cloud, configure the Supabase callback URI shown by that provider (usually `https://<project-ref>.supabase.co/auth/v1/callback`). Add `com.mjselorm.orbit://auth/callback` to Supabase Authentication > URL Configuration > Redirect URLs, and disable email/password if Google should be the only provider. Keep the Google client secret in Supabase, not in Orbit's `.env`. Apply `supabase/migrations/20261227000000_profiles.sql` in the Supabase SQL Editor to enable profile-backed roles. If profile lookup fails, Orbit still signs in the verified account with the least-privileged `student` role; lecturer and administrator access remain unavailable until the profile is readable. New profiles default to `student`; an administrator must grant lecturer access through the Supabase dashboard or SQL Editor.

Google login, PKCE callback exchange, logout, and role checks are covered by local tests. The configured Google provider and profile migration still require verification in the Supabase project. Google manages password recovery for these accounts.

See the repository [database architecture](../../../../docs/architecture/database.md) for the separate local assessment-service data map.

## Temporarily hidden AI sidebar

The default layout does not mount `AssistantPanel` (which contains the Chat and `AgentPanel` tabs), its resize handle, or its editor-toolbar toggle. The sidebar is gated in `src/App.tsx`; the activity bar and command palette expose no AI-sidebar entry point, and the editor no longer reserves its width. `AssistantPanel`, `AgentPanel`, provider integrations, settings/storage, AI service, and related tests are retained so the UI can be re-enabled later. No AI workflows were changed as part of the practical-workspace work.

## Language intelligence

Orbit configures Monaco's TypeScript/JavaScript language worker with project-wide source models and Node-style module resolution. For `.ts`, `.tsx`, `.js`, and `.jsx` files, this enables completion and auto-import suggestions, hover details, Go to Definition (`F12`), Find References (`Shift+F12`), Rename Symbol (`F2`), semantic diagnostics, and document formatting (`Shift+Alt+F`). The Problems view reports the marker count for the active file. External language-server processes for other languages are intentionally not started yet; that remains the LSP integration follow-up.

The LSP foundation currently includes a bounded JSON-RPC `Content-Length` transport helper with focused framing tests (`npm run test:lsp`). It does not launch a server, read workspace server configuration, or provide external-server language features. Those remain gated on explicit server trust/approval, lifecycle, document synchronization, and Monaco provider integration.

## Bundle size and loading

The current app already lazy-loads `MonacoEditorView` and the Assistant panel. The latest production build measured the initial JavaScript at 853.61 kB raw / 237.32 kB gzip, the Monaco view at 4,101.88 kB / 1,048.22 kB gzip, and the separate TypeScript worker at 6,963.02 kB raw. Vite continues to warn about chunks over 500 kB; the worker is emitted separately and should not be manually split without testing Monaco worker resolution and TypeScript features. The configuration's `__dirname` compatibility warning was removed by resolving the config directory from `import.meta.url`. Further page-level lazy loading should be driven by cold-start profiling and verified in the packaged desktop app, not inferred to fix the current renderer OOM.

## Debugging

The Debug Console starts a Node.js debug adapter for `.js`, `.mjs`, and `.cjs` files. It implements the Debug Adapter Protocol requests used by the UI and connects to the debuggee through Node's Inspector Protocol. Click a line-number gutter to add or remove a breakpoint, then use the Debug Console toolbar to continue, pause, step over, step into, or step out. While paused, inspect stack-frame scopes and evaluate expressions in the selected frame. Other languages and standalone DAP adapter discovery are not supported yet.

## Project templates and extensions

Creating a workspace opens a native template picker for Empty, Python, Node.js, and Web projects.
Templates create files only inside the selected folder and do not overwrite existing files.

Extensions are discovered from Orbit's local extension registry. An extension manifest declares an
ID, name, version, and bounded permissions. Installation and removal require a native approval
dialog. The Settings view lists installed extensions and their declared permissions. Unsupported
permissions are rejected before an extension can be discovered or installed. Extensions are
metadata-only and cannot execute code until an isolation and permission-enforcement design is approved.

## AI assistant

For OpenRouter, copy the repository-root `.env.example` to `.env` and set `OPENROUTER_API_KEY`, then restart Orbit. Electron loads this file in the main process; the key is not exposed to the renderer or passed in spawned child-process environments. Orbit selects OpenRouter with `meta/muse-ember-1.1:free` by default. The AI Assistant model menu offers Muse Ember 1.1 (free) and NVIDIA Nemotron 3.5 Super VL (free). Switching models saves the selection for the next response without starting a new conversation or clearing previous turns. An environment key takes precedence over a key saved in provider settings. OpenRouter uses `https://openrouter.ai/api/v1`. OpenAI, Anthropic, Google Gemini, and local OpenAI-compatible adapters remain available in the service. The local adapter defaults to Ollama at `http://127.0.0.1:11434/v1`; local endpoints are restricted to loopback addresses. The panel streams responses and saves conversation history. Keys entered in provider settings are encrypted with Electron `safeStorage`; environment keys remain in the ignored local `.env` file and are only read by the main process. Provider requests require valid credentials and network access (except local models); no live provider call is made by the automated test suite. Because workspace execution is not sandboxed, never execute untrusted code in a workspace where it can read secret files.

The adapters use OpenAI Chat Completions-compatible streaming for OpenAI, OpenRouter, and local servers, Anthropic Messages streaming for Anthropic, and Gemini `streamGenerateContent` for Google. Token usage is recorded when the provider includes it in its response. Project context is opt-in and assembles a bounded workspace outline, dependency manifests, Markdown documentation, and prompt-relevant code matches while excluding environment and credential files. A selected editor range is offered as a context toggle. Context is only sent when enabled or attached, and is persisted with the corresponding conversation turn.

## Recovery

Orbit atomically persists the active workspace and open-tab layout so they can be restored after restart. Agent task records and events persist in the local SQLite database. Requests interrupted after provider submission are marked as having an unknown outcome and are not submitted again automatically; retry requires explicit review. Unsaved editor-buffer contents are not yet restored after an application or renderer crash, so save important edits before restarting.

Conversations persist with message history and can be reopened or deleted from the panel. Assistant responses support safe basic Markdown (headings, paragraphs, lists, quotes, inline emphasis/links, and fenced code blocks); raw HTML is displayed as text, and links are limited to HTTP(S). Copy a full response or an individual code block, or regenerate the latest answer. Attach up to five files selected from the current workspace to the next message (20,000 characters per file, 40,000 total); the panel identifies the attachments, and their contents are sent to the selected provider only when that message is sent. Attached file contents are persisted with the conversation.

The **Agents** tab uses the separate Python service in `apps/ai-service` for task queueing, lifecycle management, durable local history, activity events, cancellation, and restart recovery. It starts on loopback when first opened. Electron generates a fresh service bearer token and injects the configured OpenRouter credential per task request from the main process; neither secret is exposed to the renderer or persisted by Python. Tasks retain their prompts, selected project context, responses, model/provider per attempt, and status until explicitly deleted. Switching models preserves the task conversation. Retrying an uncertain provider outcome requires explicit confirmation. This first infrastructure milestone grants agents no filesystem, shell, terminal, or workspace-write tools.
