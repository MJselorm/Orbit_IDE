# Orbit Development Environment — Current Capabilities

**Status date:** 2026-12-16  
**Scope:** Features present in the current source tree and runnable desktop/AI-service implementation. Roadmap items in `TODO.md` are not treated as implemented unless corresponding source or tests exist.

## 1. Product and Architecture

Orbit is an AI-first desktop development environment organized into two main processes:

- **Orbit Desktop** is an Electron application with a React, TypeScript, Vite, and Monaco-based workbench.
- **Orbit AI Service** is a Python 3.12+, FastAPI, SQLAlchemy, and SQLite background service.
- Desktop and service communicate through authenticated versioned HTTP APIs under `/api/v1`.
- Electron remains responsible for credentials, desktop dialogs, filesystem operations, terminals, Git, program execution, and debugger integration.
- Python owns agent task orchestration, task lifecycle, provider request attempts, persistence, and recovery.
- The current implementation is primarily for Windows and includes Windows-specific runtime detection and process handling.

## 2. Desktop Workbench

### Application shell

- Electron application window.
- Secure renderer separation and a preload bridge.
- Custom title bar.
- Minimize, maximize/restore, and close window controls.
- Dark and light themes.
- Theme switching from the interface.
- Custom color palette, typography, Lucide icons, spacing conventions, and transitions.
- Resizable and collapsible sidebars and developer panels.
- Application close handling with warnings for unsaved work or active development operations.
- Welcome screen with recent project actions.

### Main layout

- Activity bar for switching main work areas.
- Explorer sidebar.
- Source Control view.
- Search view.
- AI Assistant view.
- Agent Manager view.
- Settings interface.
- Main Monaco editor workspace.
- Primary and secondary editor groups.
- Optional split editor view.
- Right-side AI panel.
- Bottom developer panel.
- Status bar.
- Command palette.
- Notification/toast system.

### Navigation and keyboard behavior

- Sidebar view switching.
- Panel opening and collapsing.
- Command palette via the configured shortcut.
- Search shortcuts.
- Settings navigation.
- Editor, terminal, and workspace keyboard shortcuts.
- Active file and cursor position displayed in the status bar.
- Tab switching and editor-toolbar actions.

## 3. Workspace and File Management

### Workspace operations

- Open an existing project folder.
- Create a new workspace folder.
- Open a recent workspace.
- Close the current workspace.
- Switch between workspaces.
- Keep a recent-workspace list.
- Persist recent workspaces in local desktop state.
- Persist and restore open editor tabs and workspace session state.
- Refresh the project tree after relevant filesystem or Git operations.

### Explorer

- Real directory tree.
- Folder expansion and collapse.
- File icons.
- Breadcrumb-style file context.
- Contextual create, rename, and delete operations.
- Create files and folders.
- Open individual files.
- Save and Save As.
- Rename files and folders.
- Delete files and folders.
- Copy/paste-oriented file actions exposed by the interface where supported.
- Exclude `.git`, `node_modules`, and `.venv` from normal Explorer browsing.
- Workspace-relative paths are used for operations.

### Editor

- Monaco Editor integration.
- Real file editing.
- Multiple open tabs.
- Primary and secondary split editor groups.
- Tab closing.
- Active tab tracking.
- Dirty-file indicators.
- Find and replace supplied by Monaco.
- Monaco undo and redo.
- Editor keyboard shortcuts.
- Minimap toggle.
- Syntax highlighting for common project languages.
- Editor toolbar and breadcrumb context.
- Cursor position reporting.
- Selected-range context for AI requests.
- Go to a search result or code location.
- Unsaved-change detection.
- Discard warnings before closing dirty tabs, switching workspaces, deleting dirty files, switching branches, or closing the application.

### File safety

- Filesystem operations are restricted to the selected workspace.
- Workspace operations reject paths outside the selected root.
- Symbolic links are not followed.
- UTF-8 text files are limited to 5 MB for normal file opening.
- Save As is restricted to the selected workspace.
- Save operations preserve unsaved and saved content state.

## 4. Project Search

- Search for filenames in the workspace.
- Search file contents.
- Display matched lines and file locations.
- Navigate to a matching file and line.
- Search within a selected folder or the whole workspace.
- Search state and result counts in the Search view.

## 5. Integrated Terminal

- Real terminal sessions through `node-pty`.
- Terminal rendering through xterm.js.
- Multiple terminal tabs.
- Independent shell sessions.
- Terminal input and output streaming.
- Terminal resizing.
- Light and dark terminal themes.
- Selectable working directory for new terminals.
- Process exit reporting.
- Terminal-session cleanup on close or workspace change.
- Cleanup of terminal processes at application shutdown.
- Working directories are restricted to the open workspace.

## 6. Program Execution

- Runtime detection for:
  - Python.
  - Node.js and npm.
  - TypeScript/ts-node or tsx project tooling.
  - Java/JDK.
  - GCC or Clang.
- Run the active workspace file.
- Stream stdout and stderr to the Output view.
- Stop a running process.
- Send standard-input text to the running process.
- Report exit status and elapsed duration.
- Clear, copy, and rerun output.
- Run supported Python files.
- Run JavaScript and module-style JavaScript files.
- Run TypeScript projects through a project-local runner.
- Compile and run Java files.
- Compile and run C and common C++ files.
- Remove temporary C/C++ executables after execution.
- Terminate Windows process trees when stopping a run.
- Stop active runs when the workspace changes or the application closes.

## 7. Monaco and Language Intelligence

The implemented language features use Monaco's TypeScript/JavaScript language worker and workspace models.

- JavaScript and TypeScript project-wide source models.
- Completion suggestions.
- Auto-import suggestions.
- Hover information.
- Go to Definition.
- Find References.
- Rename Symbol.
- Semantic diagnostics.
- Document formatting.
- Syntax handling for many common file types.
- Problems view with active-file marker counts.
- Node-style module resolution for TypeScript/JavaScript project sources.

External Language Server Protocol integration for processes beyond Monaco's built-in workers is not implemented.

## 8. Git Integration

- Detect whether the workspace is inside a Git repository.
- Display the current branch.
- Show staged and unstaged modified files.
- View file diffs.
- Stage individual files.
- Stage all changes.
- Unstage individual files.
- Unstage all changes.
- Commit staged changes.
- Create branches.
- Switch branches.
- Pull changes using fast-forward-only behavior.
- Push changes to configured remotes.
- View recent commit history.
- Refresh repository status after Git operations.
- Warn before discarding unsaved editor buffers during branch switching.
- Use the installed Git executable and repository-configured remotes/credentials.

## 9. Debugging

The implemented debugger is a Node.js Debug Adapter Protocol integration.

- Add and remove line breakpoints.
- Start a Node.js debug session.
- Stop debugging.
- Continue execution.
- Pause execution.
- Step over.
- Step into.
- Step out.
- Inspect stack-frame scopes.
- Inspect variable values.
- Evaluate expressions in a selected stack frame.
- Display debug console output and events.
- Support `.js`, `.mjs`, and `.cjs` debug targets.

Standalone external DAP adapter discovery and debuggers for languages beyond the existing Node.js adapter are not implemented.

## 10. AI Assistant

### Provider support

- OpenRouter integration.
- OpenAI-compatible chat integration.
- Anthropic Messages integration.
- Google Gemini integration.
- Local OpenAI-compatible server support.
- OpenRouter model selection.
- Built-in OpenRouter models:
  - Muse Ember 1.1.
  - NVIDIA Nemotron 3.5 Super VL Free.
- Provider switching.
- Provider/model configuration in desktop settings.
- Streaming responses.
- Stream event handling in the desktop.
- Token and usage tracking when the provider supplies usage data.

### Credentials

- OpenRouter credentials are loaded from a local `.env` or provider settings.
- The environment key is removed from child-process environment inheritance.
- Provider settings can use Electron `safeStorage`.
- API keys are kept out of the renderer and service database.
- The provider credential is injected into agent-service requests in memory.
- Missing credentials and invalid providers are surfaced as errors.
- Local model endpoints are restricted to loopback addresses.

### Chat and conversation behavior

- AI conversation panel.
- Message history.
- Multiple persisted conversations.
- Open and delete conversations.
- Message regeneration.
- Streaming markdown response rendering.
- Safe basic Markdown rendering:
  - Headings.
  - Paragraphs.
  - Lists.
  - Quotes.
  - Inline emphasis.
  - HTTP(S) links.
  - Fenced code blocks.
- Raw HTML is displayed as text rather than executed.
- Copy full responses.
- Copy individual code blocks.
- Usage and provider status display.
- Error handling for provider/network failures.

### Project context

- Opt-in project context attachment.
- Bounded workspace outline.
- Dependency-manifest discovery.
- Project Markdown-document discovery.
- Prompt-relevant code search.
- Selected editor-range context.
- Up to five workspace file attachments.
- 20,000-character limit per attached file.
- 40,000-character combined attachment limit.
- Context and attachment contents are persisted with the corresponding turn.
- Sensitive environment and credential files are excluded from normal context assembly.

### Visual understanding

- Attach PNG, JPEG, and WebP workspace images to AI chat messages.
- Support images up to 4 MB each and no more than five attachments per message.
- Display pending image thumbnails and attached-image history in the chat.
- Send visual inputs to vision-capable OpenAI-compatible/OpenRouter, Anthropic, Gemini, and local OpenAI-compatible models.
- Preserve image attachments in local conversation history.
- Analyze screenshots, code screenshots, error dialogs, diagrams, architecture illustrations, and UI mockups when the selected model supports vision.

### Intent-to-action routing

- Classify chat and agent requests before execution.
- Distinguish explanation, analysis, generation, modification, creation, planning, documentation, and investigation intents.
- Route ordinary coding requests to the existing Ask, Explain, Generate, Fix, Refactor, Create, or Modify chat action.
- Route terminal, test, build, deployment, and other external-tool requests to the Agents workflow.
- Map agent requests to Explore, Plan, Requirements, Implement, Investigate, Review, or Document workflows.
- Detect whether workspace or selected-code context is needed.
- Ask for clarification instead of executing highly vague instructions.

### Context management

- Combine conversation history, opt-in workspace retrieval, selected code, and attachment context.
- Retrieve prompt-relevant workspace code and project sections instead of automatically sending entire project files.
- Label attached text sources with explicit `SOURCE:` references.
- Preserve source-backed context and conversation history when switching models.
- Keep project context opt-in and treat workspace, attachment, and visual content as untrusted reference material.
- Detect and prioritize the latest user corrections over earlier conflicting instructions.
- Limit project context, attachment text, and agent context to existing documented size bounds.

### AI coding actions

- Explain selected code.
- Generate code.
- Fix reported errors.
- Refactor code.
- Generate files.
- Modify existing files.
- Preview proposed changes.
- Display diffs.
- Review and accept or reject proposed changes.
- Apply accepted workspace changes through the desktop.

## 11. Python Agent Service

### Service foundation

- FastAPI application.
- Versioned `/api/v1` routes.
- Bearer authentication for local API calls.
- Loopback-only binding.
- Interactive API documentation disabled.
- Health endpoint.
- Provider discovery endpoint.
- Structured application logging.
- Configuration management.
- SQLite database initialization.
- Alembic migrations.
- Service startup and shutdown lifecycle.
- Electron-managed service process lifecycle.
- Fresh bearer token generated per service process.

### Task lifecycle

- Create agent tasks.
- Queue tasks.
- Prioritize queued work.
- Schedule tasks.
- Track typed task states.
- Persist valid lifecycle transitions.
- Complete tasks.
- Fail tasks.
- Cancel tasks.
- Mark provider outcomes as unknown.
- Prevent invalid task or provider-attempt state transitions.
- Prevent duplicate task execution.
- Persist task prompts and responses.
- Persist selected project context.
- Persist model/provider information for each turn.
- Persist task actions and activity events.
- Retrieve task summaries and task details.
- Retrieve task events.
- Retrieve task conversation history.
- Delete retained task history.
- Recover interrupted attempts after service restart.

### Execution infrastructure

- Asynchronous single-worker queue.
- Central orchestration coordinator.
- Provider abstraction interface.
- OpenRouter HTTPX provider adapter.
- Multi-turn execution.
- Conversation context preservation across turns.
- Model switching without clearing earlier conversation history.
- Structured provider response parsing.
- Configurable response-size limits.
- Cancellation endpoints.
- Cancellation propagation to active operations.
- Provider request-attempt IDs.
- Provider attempt states:
  - `PENDING`
  - `SUBMITTED`
  - `SUCCEEDED`
  - `FAILED`
  - `OUTCOME_UNKNOWN`
  - `CANCELLED`
- Request outcome safety to prevent automatic blind resubmission.
- Explicit retry confirmation for uncertain provider outcomes.
- Service-restart handling that marks post-submission unknown outcomes instead of retrying blindly.

### Agent actions

The service can emit structured, reviewable action proposals:

- File-change proposals.
- Create and modify file operations.
- Terminal/command proposals.
- Agent workflow modes:
  - Explore.
  - Plan.
  - Requirements analysis.
  - Implement.
  - Investigate.
  - Review.
  - Document.

Desktop review/action bridges support:

- Approve an action.
- Reject an action.
- Start an approved action.
- Finish an action with a result.
- Apply reviewed file changes.
- Review exact command text, working directory, and package-script contents.
- Execute approved command actions.
- Cancel an approved command execution.

The orchestrator's current system instructions explicitly prohibit direct filesystem, shell, terminal, or workspace access. A proposal must pass through the desktop approval and execution bridge.

## 12. Agent Desktop Interface

- Agent Manager view.
- Task cards.
- Task status display.
- Task progress indicators.
- Execution/activity view.
- Task history.
- Model selection for agent tasks.
- Workflow selection.
- Context attachment.
- Open task details.
- Add follow-up messages.
- Cancel tasks.
- Retry failed or uncertain attempts.
- Approve, reject, or review proposed agent actions.
- Delete task history.
- Start and stop the local AI service.
- Surface service connection/disconnection state.
- Stream command execution events to the interface.

Live task activity is streamed to the Agent panel through an authenticated server-sent events stream, with incremental polling available as a fallback. There is no general autonomous tool-execution loop.

## 13. Security and Data Handling

- Renderer isolation through Electron context isolation and a preload API.
- IPC surface limited to explicitly exposed methods.
- Workspace operations confined to the selected workspace.
- Terminal working directories confined to the selected workspace.
- Agent task credentials do not enter the renderer or Python database.
- Credentials are supplied with each request and held in memory as needed.
- Credentials are excluded from task records and event payloads.
- Credential values are not logged.
- SQLite task data remains local under Electron application data.
- Task deletion removes associated retained task history.
- Hidden model chain-of-thought is not persisted.
- Provider requests use at-most-one automatic submission policy.
- Uncertain provider outcomes require explicit confirmation before retry.
- Action proposals require explicit review; file deletion is not proposed by the current service protocol.
- Package-script command proposals are verified against `package.json` before execution.

## 14. Testing and Validation

### Electron/Node tests

The development-tools package includes focused Node test suites for:

- Workspace file operations.
- Git integration.
- Node debug adapter behavior.
- AI provider behavior.
- AI service behavior.
- Agent service behavior.
- Markdown rendering.

The package also provides build and typecheck scripts:

- `npm run build`
- `npm run typecheck`
- `npm run test:workspace`
- `npm run test:git`
- `npm run test:debug`
- `npm run test:ai`

### Python tests

The AI service includes pytest coverage for:

- Database migrations.
- API routes and authentication.
- Agent actions.
- Orchestration and lifecycle behavior.
- OpenRouter provider behavior.

Python checks are defined as:

- `uv run pytest -q`
- `uv run ruff check app tests`

## 15. Current Limitations and Not-Yet-Implemented Features

The following major areas are not present or not complete in the implementation:

- External language-server integration.
- Generic standalone DAP adapter discovery.
- Debugging for languages outside the Node.js adapter.
- Autonomous filesystem, shell, terminal, test, or build tools directly operated by the agent runtime.
- General agent tool registry and execution engine.
- Central permission engine for unrestricted agent operations.
- Agent-initiated file deletion.
- Workspace trust settings.
- Configurable Ask Every Time / autonomous / restricted permission modes.
- Emergency agent termination beyond task cancellation and command cancellation.
- Specialized Planner, Developer, Testing, Reviewer, and Documentation agents.
- Agent delegation, handoffs, shared team context, and conflict coordination.
- Live approval/change-review UX for every future agent capability.
- VS Code-style extension architecture and extension marketplace.
- Project templates and custom project initialization.
- Multi-root workspaces and workspace profiles.
- Persistent codebase indexing or semantic code search.
- Project memory and reusable custom agent workflows.
- Remote SSH workspaces and remote terminals.
- Real-time collaboration or shared editing.
- Team permissions and shared agent sessions.
- Windows installer, signed builds, and automatic updates.
- Linux and macOS support.
- Production crash reporting and complete operational telemetry.
- Full end-to-end, reliability, packaging, and interrupted-task test coverage.
- Completed M6 production hardening and distribution work.

## 16. Summary

The current repository contains a working desktop IDE prototype/implementation with real workspace editing, terminal access, runtime execution, Git operations, Node debugging, Monaco intelligence, provider-based AI chat, project context, and a durable Python agent-task service.

The major implemented backend milestone is agent task orchestration and reviewable action proposals. Direct agent autonomy, tool execution, permissions, external LSP support, remote development, extensions, collaboration, production packaging, and advanced ecosystem features remain roadmap work.
