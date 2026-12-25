# Orbit Desktop Editor

Orbit is an Electron desktop editor built with React, TypeScript, Vite, and Monaco. It starts without a workspace; choose a folder to browse and edit real files.

## Run

From this directory:

```powershell
npm install
npm run build
npm start
```

`npm run test:workspace` runs the focused file-access tests.
`npm run test:git` runs the focused Git integration tests.
`npm run test:debug` runs the focused Node.js debug adapter tests.
`npm run test:ai` runs the AI service, provider adapter, and Markdown parser tests.
`npm run test:recovery` checks atomic workspace-state persistence.
`npm run test:security` checks renderer navigation and external-link URL restrictions.

## File operations

Use the Explorer toolbar to open a workspace folder, open an individual file, or create a file or folder. Right-click a tree entry to rename or delete it. Edit with Monaco and save with `Ctrl+S`; `Ctrl+Shift+S` opens Save As. Closing a dirty tab, deleting dirty files, switching workspaces, or closing the app warns before discarding changes.

Filesystem access is limited to the folder explicitly selected in the desktop app. The Explorer omits `.git`, `node_modules`, and `.venv` directories, does not follow symbolic links, and opens UTF-8 text files up to 5 MB. File operations outside the selected workspace are rejected. Save As is also scoped to that workspace.

## Integrated terminal

The Developer Panel runs real project shells through `node-pty` and renders them with xterm.js. Open the panel and choose **Terminal** to create independent terminal tabs; input, resize events, output, and exit status are connected to the underlying process. Use the folder button to choose the working directory for subsequently created terminals. For safety, terminal directories must remain inside the open workspace. Closing a tab, changing or closing the workspace, closing the desktop window, or a process exit cleans up its terminal session. The terminal follows the editor's light/dark theme.

## Git source control

Open the **Source Control** view to detect the current Git repository and branch, inspect staged and unstaged diffs, stage or unstage individual files or all changes, and create commits. The view also supports creating and switching branches, fast-forward-only pulls, pushes, and recent commit history. Git operations use the installed `git` executable and the repository's configured remotes and credentials. Switching branches asks before discarding unsaved editor buffers; the workspace is refreshed after the switch.

## Code execution

Use **Run: Run Active File** in the command palette or `Ctrl+F5` to execute the active workspace file; output and errors stream to the Developer Panel's **Output** view. The output toolbar supports rerunning, copying, clearing, and stopping a run. While a program is running, use the input box to send it newline-terminated standard input. Completed runs report their exit status and duration. `F5` starts the existing JavaScript debugger and `Shift+F5` stops the active run. Orbit detects Python, Node.js/npm/TypeScript, Java/JDK, and GCC/Clang toolchains on the system PATH. It runs `.py`, `.js`/`.mjs`/`.cjs`, `.ts`/`.tsx`, `.java`, `.c`, and common C++ file types. TypeScript runs only through a project-local `tsx` or `ts-node` executable; it never downloads or globally installs a runner automatically. Java files are compiled and launched; C/C++ files are compiled to a temporary executable that is removed after the run. Runs are stopped on workspace changes, workspace close, and app shutdown. On Windows, stopping a run terminates the spawned process tree to avoid leaving child processes behind.

## Programming practicals

The default Welcome tab is a practical dashboard with a small starter catalog, course filtering, workspace shortcuts, and recent workspaces. Choose an exercise with an open workspace to create or reopen its Python starter file. The practical question appears beside the existing Monaco editor and includes the statement, constraints, sample input/output, marks, grading criteria, and a countdown. The existing Developer Panel Output view runs the saved solution and accepts standard input. Edits are autosaved while a practical is active.

This is an initial UI and workflow foundation, not a complete examination system. The catalog and progress figures are local placeholders; course/question authoring, hidden and visible test evaluation, scoring, submission confirmation, persistent attempts, result reports, and multi-question navigation are not implemented. The Submit control is disabled until a grading/submission service exists. The timer is an in-app countdown and does not submit work on expiry.

The practical flow reuses `MonacoEditorView`, workspace file creation and persistence through `orbitBridge`, existing runtime detection and `runProgram`, and the `DeveloperPanel` Output/Terminal views. It does not introduce another editor or execution backend.

## Temporarily hidden AI sidebar

The default layout does not mount `AssistantPanel` (which contains the Chat and `AgentPanel` tabs), its resize handle, or its editor-toolbar toggle. The sidebar is gated in `src/App.tsx`; the activity bar and command palette expose no AI-sidebar entry point, and the editor no longer reserves its width. `AssistantPanel`, `AgentPanel`, provider integrations, settings/storage, AI service, and related tests are retained so the UI can be re-enabled later. No AI workflows were changed as part of the practical-workspace work.

## Language intelligence

Orbit configures Monaco's TypeScript/JavaScript language worker with project-wide source models and Node-style module resolution. For `.ts`, `.tsx`, `.js`, and `.jsx` files, this enables completion and auto-import suggestions, hover details, Go to Definition (`F12`), Find References (`Shift+F12`), Rename Symbol (`F2`), semantic diagnostics, and document formatting (`Shift+Alt+F`). The Problems view reports the marker count for the active file. External language-server processes for other languages are intentionally not started yet; that remains the LSP integration follow-up.

The LSP foundation currently includes a bounded JSON-RPC `Content-Length` transport helper with focused framing tests (`npm run test:lsp`). It does not launch a server, read workspace server configuration, or provide external-server language features. Those remain gated on explicit server trust/approval, lifecycle, document synchronization, and Monaco provider integration.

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

For OpenRouter, copy the repository-root `.env.example` to `.env` and set `OPENROUTER_API_KEY`, then restart Orbit. Electron loads this file in the main process; the key is not exposed to the renderer or child processes, and Orbit selects OpenRouter with `meta/muse-ember-1.1:free` by default. The AI Assistant model menu offers Muse Ember 1.1 (free) and NVIDIA Nemotron 3.5 Super VL (free). Switching models saves the selection for the next response without starting a new conversation or clearing previous turns. An environment key takes precedence over a key saved in provider settings. OpenRouter uses `https://openrouter.ai/api/v1`. OpenAI, Anthropic, Google Gemini, and local OpenAI-compatible adapters remain available in the service. The local adapter defaults to Ollama at `http://127.0.0.1:11434/v1`; local endpoints are restricted to loopback addresses. The panel streams responses and saves conversation history. Keys entered in provider settings are encrypted with Electron `safeStorage`; environment keys remain in the ignored local `.env` file and are only read by the main process. Provider requests require valid credentials and network access (except local models); no live provider call is made by the automated test suite.

The adapters use OpenAI Chat Completions-compatible streaming for OpenAI, OpenRouter, and local servers, Anthropic Messages streaming for Anthropic, and Gemini `streamGenerateContent` for Google. Token usage is recorded when the provider includes it in its response. Project context is opt-in and assembles a bounded workspace outline, dependency manifests, Markdown documentation, and prompt-relevant code matches while excluding environment and credential files. A selected editor range is offered as a context toggle. Context is only sent when enabled or attached, and is persisted with the corresponding conversation turn.

## Recovery

Orbit atomically persists the active workspace and open-tab layout so they can be restored after restart. Agent task records and events persist in the local SQLite database. Requests interrupted after provider submission are marked as having an unknown outcome and are not submitted again automatically; retry requires explicit review. Unsaved editor-buffer contents are not yet restored after an application or renderer crash, so save important edits before restarting.

Conversations persist with message history and can be reopened or deleted from the panel. Assistant responses support safe basic Markdown (headings, paragraphs, lists, quotes, inline emphasis/links, and fenced code blocks); raw HTML is displayed as text, and links are limited to HTTP(S). Copy a full response or an individual code block, or regenerate the latest answer. Attach up to five files selected from the current workspace to the next message (20,000 characters per file, 40,000 total); the panel identifies the attachments, and their contents are sent to the selected provider only when that message is sent. Attached file contents are persisted with the conversation.

The **Agents** tab uses the separate Python service in `apps/ai-service` for task queueing, lifecycle management, durable local history, activity events, cancellation, and restart recovery. It starts on loopback when first opened. Electron generates a fresh service bearer token and injects the configured OpenRouter credential per task request from the main process; neither secret is exposed to the renderer or persisted by Python. Tasks retain their prompts, selected project context, responses, model/provider per attempt, and status until explicitly deleted. Switching models preserves the task conversation. Retrying an uncertain provider outcome requires explicit confirmation. This first infrastructure milestone grants agents no filesystem, shell, terminal, or workspace-write tools.
