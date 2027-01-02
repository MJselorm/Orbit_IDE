# TODO.md — Orbit Programming Practicals

**Project:** Desktop programming practical and examination environment  
**Foundation:** Electron + React + TypeScript + Monaco Editor  
**Execution:** Existing Orbit runtime detection, workspace, terminal, and run infrastructure  
**Development approach:** Incremental, modular implementation

---

# Project Vision

Make Orbit a focused desktop environment for students to practise and complete programming practical examinations. The primary workflow is:

1. Select a course and practical exercise.
2. Read the question and requirements alongside the editor.
3. Write and run code in a saved workspace.
4. Evaluate, submit, and review local results; central exam services remain future work.

The existing Electron/React/Monaco editor, execution runtime, terminal, file management, and AI services remain in place. AI is a secondary capability and its sidebar is temporarily hidden from the default interface, not deleted.

## Practical examination roadmap

- [ ] Complete role-based registration (Lecturer vs. Student), app-user provisioning, and authorization of practical actions. Neon email/password sign-in, account creation, conditional verification, session gating/restoration, and logout are implemented but not live-verified against the service.
- [ ] Live-verify Neon registration/login, verification email where enabled, logout, and session restoration after restarting Electron. Social OAuth remains deferred pending a Neon-supported desktop flow.
- [ ] Add server-backed Lecturer-created rooms, shareable deep links, and authenticated joining; current ID lookup only matches the local catalog.
- [ ] Add configurable exam timers, access windows, and security/proctoring restrictions per room.
- [x] Put a practical-exercise dashboard on the default Welcome tab, with course filtering and workspace entry points.
- [x] Add an initial Python practice catalog and a question panel with requirements, sample I/O, marks, and grading criteria.
- [x] Reuse Monaco, saved workspace files, runtime detection, run controls, and integrated output for practice.
- [x] Add a per-exercise countdown and debounced autosave while a practice is active.
- [x] Surface visible test-case fixtures beside each practical question for manual output verification.
- [x] Add local JSON catalog authoring/import for courses, exams, Python questions, starter files, and visible/hidden cases.
- [x] Implement a bounded Python-only evaluator, visible-case results, hidden checks on submission, and local scoring (not an OS sandbox).
- [x] Implement local confirmed/time-expiry submission, per-question attempts, and computed reports.
- [ ] Use centralized institution/course data and shared submissions; the current catalog and attempts are per-user local JSON.
- [ ] Fix exam-room timer initialization to use the examination duration, then verify the entire flow on supported laptop sizes.

## Stabilization and release gates

- [x] Fix the Neon sign-up UI's undefined error-message type handling.
- [x] Filter credential-like variables from ordinary execution, debuggee, terminal, and Python-service child environments.
- [ ] Diagnose and resolve the latest Electron renderer out-of-memory exit; verify a non-blank cold start through `npm start`.
- [ ] Live-verify dashboard, editor, execution, practical timer, submission dialogs, and Neon auth UI. Automated tests are not a substitute.
- [ ] Decide and approve central persistence/auth architecture before any data migration or schema change.
- [ ] Design an OS-level isolation model before describing practical code execution as safe for hostile submissions.
- [ ] Complete Windows accessibility, crash-recovery, performance, and distribution checks.

## Temporarily hidden AI UI

- The right-side `AssistantPanel` (including its `AgentPanel` tab), its resize handle, and its editor-toolbar toggle are gated off in `apps/ide/extensions/development-tools/src/App.tsx`.
- AI provider integrations, settings, backend services, component implementations, and their tests remain unchanged. The default editor layout no longer allocates width to the AI panel.

## Reused Orbit components

- The practical workspace reuses the existing Monaco editor, workspace file APIs, runtime detection, `runProgram` execution bridge, streamed output view, terminal, developer-panel resizing, and saved-file autosave path.
- The question panel is additive; it does not replace the IDE workbench or execution infrastructure.

Development will proceed incrementally. Each milestone must be functional and tested before moving to the next.

---

# M0 — UI Foundation

**Goal:** Build a complete, polished desktop IDE interface.

### Desktop Foundation
- [x] Electron desktop application.
- [x] React + TypeScript frontend.
- [x] Vite development environment.
- [x] Secure Electron main/renderer separation.
- [x] Preload bridge architecture.
- [x] Application window and title bar.

### Design System
- [x] Establish application color palette.
- [x] Implement dark theme.
- [x] Implement light theme.
- [x] Configure typography.
- [x] Integrate Lucide icons.
- [x] Establish spacing and component conventions.
- [x] Add subtle animations and transitions.

### Main Workbench
- [x] Activity bar.
- [x] Explorer sidebar.
- [x] Editor workspace.
- [x] Editor tabs.
- [x] Breadcrumb navigation.
- [ ] Right-side AI panel (temporarily hidden from the primary experience; implementation retained).
- [x] Bottom developer panel.
- [x] Status bar.
- [x] Resizable and collapsible panels.

### Editor Interface
- [x] Integrate Monaco Editor.
- [x] Configure syntax highlighting.
- [x] Add sample code files.
- [x] Implement editor tabs.
- [x] Configure minimap.
- [x] Add editor toolbar.

### AI Interface
- [x] AI assistant panel.
- [x] Conversation interface.
- [x] Chat input.
- [x] Suggested prompts.
- [x] Model selector interface.
- [x] Agent status indicators.
- [x] Agent activity interface.
- [x] Agent Manager interface.
- [x] Task cards and progress indicators.

### Additional Interfaces
- [x] Welcome screen.
- [x] Practical dashboard and starter exercise catalog.
- [x] Recent projects interface.
- [x] Command palette.
- [x] Search interface.
- [x] Settings interface.
- [x] Terminal interface.
- [x] Problems panel.
- [x] Output panel.
- [x] Debug Console interface.
- [x] Notification system.

### UI Interactions
- [x] Sidebar navigation.
- [x] Panel toggling.
- [x] Tab closing.
- [x] Theme switching.
- [x] Command palette shortcuts.
- [x] Search shortcuts.
- [x] Settings navigation.
- [x] Keyboard shortcuts.

### M0 Completion Criteria
- [x] Desktop application launches.
- [x] Main workbench is visually complete.
- [x] Monaco renders sample code.
- [x] Major UI interactions work.
- [x] No TypeScript errors.
- [x] Production build succeeds.

### Practical examination foundations
- [x] Present practice exercises and workspace entry points on the default dashboard.
- [x] Open a practice question beside the existing Monaco editor.
- [x] Reuse Orbit's saved-file execution and integrated output panel.
- [ ] Automated test-case evaluation and scoring.
- [ ] Submission records, attempt history, and performance reports.
- [ ] Authoring and persistent course/examination data.

**Scope restriction:** No real AI, filesystem operations, terminal execution, database, Git or backend functionality.

---

# M1 — Core Editor

**Goal:** Transform the UI prototype into a functional code editor.

### File Management
- [x] Open files.
- [x] Create files.
- [x] Save files.
- [x] Save As.
- [x] Rename files.
- [x] Delete files.
- [x] Create folders.
- [x] Delete folders.
- [x] Read file contents.
- [x] Write file contents.
- [x] Detect unsaved changes.
- [x] Warn before discarding unsaved changes.

### Editor Functionality
- [x] Real Monaco editing.
- [x] Multiple open files.
- [x] Tab switching.
- [x] Tab closing.
- [x] Dirty-file indicators.
- [x] Find and replace.
- [x] Editor keyboard shortcuts.
- [x] Undo and redo.
- [x] Multiple editor groups.
- [x] Split editor views.

### Workspace Management
- [x] Open project folder.
- [x] Open existing workspace.
- [x] Create workspace.
- [x] Close workspace.
- [x] Workspace switching.
- [x] Recent projects.
- [x] Remember recent workspace state.
- [x] Restore previously opened tabs.

### Project Search
- [x] Search filenames.
- [x] Search file contents.
- [x] Display matching results.
- [x] Navigate to search results.
- [x] Search within selected folders.

### M1 Completion Criteria
- [x] Open an existing project.
- [x] Create and edit files.
- [x] Save changes.
- [x] Reopen saved files.
- [x] Manage multiple editor tabs.
- [x] Search project contents.
- [x] Restore recent workspaces.

---

# M2 — Developer Environment

**Goal:** Make the IDE capable of running and managing real software projects.

### Integrated Terminal
- [x] Integrate xterm.js.
- [x] Integrate node-pty.
- [x] Terminal sessions.
- [x] Terminal tabs.
- [x] Terminal resizing.
- [x] Terminal themes.
- [x] Working directory management.
- [x] Process termination.
- [x] Terminal session lifecycle management.

### Code Execution
- [x] Detect installed runtimes.
- [x] Run Python programs.
- [x] Run JavaScript programs.
- [x] Run TypeScript projects.
- [x] Run Java programs.
- [x] Support C/C++ toolchains.
- [x] Display execution output.
- [x] Display execution errors.
- [x] Manage running processes.

### Language Intelligence
- [ ] External Language Server Protocol integration.
- [x] Monaco TypeScript/JavaScript language worker.
- [x] Autocomplete.
- [x] Hover information.
- [x] Go to definition.
- [x] Find references.
- [x] Rename symbols.
- [x] Code diagnostics.
- [x] Code formatting.
- [x] Import suggestions.

### Git Integration
- [x] Detect Git repositories.
- [x] Display current branch.
- [x] Show modified files.
- [x] View file diffs.
- [x] Stage changes.
- [x] Unstage changes.
- [x] Commit changes.
- [x] Create branches.
- [x] Switch branches.
- [x] Pull and push.
- [x] View commit history.

### Debugging
- [x] Debug Adapter Protocol integration.
- [x] Breakpoints.
- [x] Start debugging.
- [x] Pause execution.
- [x] Step over.
- [x] Step into.
- [x] Step out.
- [x] Inspect variables.
- [x] Debug console.

### M2 Completion Criteria
- [x] Run real programs.
- [x] Use integrated terminals.
- [x] Receive available language intelligence.
- [x] Manage Git repositories.
- [x] Debug supported programs.
- [ ] Integrate and verify external language servers.

---

# M3 — AI Assistant

**Goal:** Introduce project-aware AI assistance.

### Existing AI Infrastructure — Electron/TypeScript
- [x] Provider abstraction.
- [x] Model configuration.
- [x] API key management.
- [x] Secure credential storage.
- [x] Streaming responses.
- [x] Conversation management.
- [x] Error handling.
- [x] Token and usage tracking.

### Provider Integration
- [x] OpenAI integration.
- [x] OpenRouter integration.
- [x] Anthropic integration.
- [x] Google Gemini integration.
- [x] Local model integration.
- [x] Model selection.
- [x] Provider switching.

### AI Chat
- [x] AI conversations.
- [x] Message history.
- [x] Markdown rendering.
- [x] Code block rendering.
- [x] Code copying.
- [x] Message regeneration.
- [x] Conversation management.
- [x] Context attachments.

### Project Understanding
- [x] Read project structure.
- [x] Retrieve relevant project files.
- [x] Understand dependencies.
- [x] Understand project documentation.
- [x] Search relevant code.
- [x] Provide selected-code context.
- [x] Implement project context management.

### AI Coding Actions
- [x] Explain selected code.
- [x] Generate code.
- [x] Fix errors.
- [x] Refactor code.
- [x] Generate files.
- [x] Modify existing files.
- [x] Preview proposed changes.
- [x] Display diffs.
- [x] Accept or reject changes.

### M3 Completion Criteria
- [x] AI can communicate with configured providers.
- [x] AI can understand project context.
- [x] AI can explain and generate code.
- [x] AI can propose file modifications.
- [x] User can review and approve changes.

**Architecture boundary:** Existing Electron/Node provider integrations and credential storage must remain distinct from the Python agent runtime. Do not duplicate existing functionality unnecessarily.

---

# M4 — Autonomous Agent System

**Goal:** Transform Orbit from an AI coding assistant into an agent-oriented development environment.

M4 introduces a model-independent agent execution system. The model reasons and requests actions; Orbit's orchestration runtime manages task execution, tools, permissions and results.

## M4.1 — Agent Architecture

### Desktop Application — Electron/TypeScript
- [x] Maintain the existing provider credential authority.
- [x] Communicate with the Python service through a versioned local API.
- [x] Authenticate service requests.
- [x] Provide model-selection controls.
- [x] Display task progress and agent activity.
- [x] Display approval requests.
- [x] Display execution history.
- [x] Handle service connection and disconnection.
- [x] Handle service startup and shutdown.

### AI Service — Python/FastAPI
- [x] Establish the Python application structure.
- [x] Implement configuration management.
- [x] Implement versioned API endpoints.
- [x] Implement authenticated local communication.
- [x] Establish service health checks.
- [x] Implement structured logging.
- [x] Implement database initialization and migrations.
- [x] Implement service lifecycle management.

## M4.2 — Agent Infrastructure

**Goal:** Establish the execution infrastructure independently of specific agent capabilities.

### Execution Engine
- [x] Implement the asynchronous agent execution worker.
- [x] Implement model request and response handling.
- [x] Implement structured tool-call handling.
- [x] Implement execution result processing.
- [x] Implement configurable execution limits.
- [x] Support streaming progress events.

### Lifecycle Management
- [x] Define typed task states.
- [x] Implement valid state transitions.
- [x] Persist lifecycle transitions.
- [x] Handle task completion.
- [x] Handle task failure.
- [x] Handle task cancellation.
- [x] Prevent invalid state transitions.

### Orchestration
- [x] Implement the central orchestration coordinator.
- [x] Define a provider interface.
- [x] Implement model-independent orchestration.
- [x] Support multi-turn execution.
- [x] Preserve conversation context.
- [x] Preserve task instructions and decisions.
- [x] Process tool results and continue execution.
- [x] Support model switching during an ongoing task.

### Task Queue
- [x] Implement a service-owned task queue.
- [x] Persist queued tasks.
- [x] Support task prioritization.
- [x] Support task scheduling.
- [x] Prevent duplicate task execution.
- [x] Handle queue interruption and recovery.

### Task State and Persistence
- [x] Implement SQLAlchemy models.
- [x] Implement repositories.
- [x] Configure Alembic migrations.
- [x] Persist task records.
- [x] Persist conversations and messages.
- [x] Persist model/provider information per turn.
- [x] Persist execution state.
- [x] Persist task outputs.
- [x] Support task history retrieval.

### Activity Tracking
- [x] Implement correlated task events.
- [x] Record agent status changes.
- [x] Record provider request attempts.
- [x] Record tool requests and results.
- [x] Record errors and recovery events.
- [x] Stream activity updates to Electron.
- [x] Maintain chronological execution history.

### Execution History
- [x] Implement versioned history endpoints.
- [x] Retrieve individual tasks.
- [x] Retrieve task conversations.
- [x] Retrieve task events.
- [x] Retrieve provider execution records.
- [x] Support pagination.
- [x] Support task-history deletion.

### Cancellation
- [x] Implement authenticated cancellation endpoints.
- [x] Support cancellation of queued tasks.
- [x] Support cancellation of running tasks.
- [x] Propagate cancellation to active asynchronous operations.
- [x] Handle provider requests that cannot be cancelled.
- [x] Persist cancellation status.

### Failure Recovery
- [x] Detect interrupted tasks after service restart.
- [x] Reconcile persisted task states.
- [x] Recover queued tasks.
- [x] Recover eligible interrupted executions.
- [x] Preserve conversation and execution history.
- [x] Detect provider requests with uncertain outcomes.
- [x] Prevent automatic duplicate provider submissions.
- [x] Require explicit approval before retrying uncertain requests.
- [x] Record recovery decisions and outcomes.

### M4 Infrastructure Completion Criteria
- [x] Create and queue agent tasks.
- [x] Execute tasks through the Python service.
- [x] Preserve task state across restarts.
- [x] Preserve conversations across model switches.
- [x] Stream task progress to Electron.
- [x] Cancel tasks successfully.
- [x] Recover interrupted tasks safely.
- [x] Prevent automatic duplicate provider submissions.
- [x] Pass service, API, persistence and integration tests.

## M4.3 — Provider and Model Architecture

**Goal:** Make agent execution independent of the selected AI provider or model.

### Provider Integration
- [x] Define a Python provider port/interface.
- [x] Implement the initial OpenRouter provider adapter using HTTPX.
- [x] Support streaming responses.
- [x] Support structured tool calls.
- [x] Support provider error handling.
- [x] Support provider-specific capability detection.
- [x] Avoid duplicating credential ownership.

### Credential Architecture
- [x] Keep provider credentials owned by Electron's main process.
- [x] Inject credentials into Python through authenticated per-request communication.
- [x] Keep injected credentials in memory only as required for the request.
- [x] Never persist provider credentials in the Python database.
- [x] Never expose credentials to the renderer.
- [x] Redact credentials from logs, events and error messages.
- [x] Handle missing or expired credentials safely.

### Model Switching
- [x] Support selecting a model for each task turn.
- [x] Preserve task context when switching models.
- [x] Preserve conversation history.
- [x] Preserve relevant tool results.
- [x] Record the model used for each response.
- [x] Handle models with different tool-calling capabilities.
- [x] Handle context-window differences.
- [x] Never silently switch to a paid model.
- [x] Handle provider rate limits and failures.

### Initial Models
- [x] Muse Ember 1.1 — existing OpenRouter selection.
- [x] NVIDIA Nemotron 3.5 Super VL Free — selectable OpenRouter model.

### M4 Provider Completion Criteria
- [x] Switch models during an active task.
- [x] Continue the task without losing context.
- [x] Retrieve credentials securely for provider requests.
- [x] Avoid credential persistence in Python.
- [x] Handle provider failures without silently changing providers.

## M4.4 — Identity, Authentication and Retention

### Identity
- [x] Implement a local principal representing the Orbit installation/user.
- [x] Implement opaque workspace identifiers.
- [x] Associate tasks with their owning principal.
- [ ] Associate tasks with an optional workspace.
- [x] Validate workspace ownership for task operations.

### Local API Security
- [x] Generate a local API authentication token.
- [x] Authenticate service endpoints.
- [x] Restrict service binding to localhost.
- [x] Validate request origins and authorization.
- [x] Protect against unauthorized local API access.
- [x] Avoid exposing internal service endpoints to the renderer.

### Retention
- [x] Persist task conversations locally.
- [x] Persist user prompts and visible assistant responses.
- [x] Persist operational events and execution history.
- [x] Preserve completed tasks across restarts.
- [x] Preserve interrupted tasks across restarts.
- [x] Support individual task-history deletion.
- [x] Never persist API credentials in task records.
- [x] Do not persist hidden model chain-of-thought.
- [x] Document local storage and retention behaviour.

### Retention Completion Criteria
- [x] Completed tasks remain accessible after restart.
- [x] Interrupted tasks retain their context.
- [x] Model switching does not erase conversation history.
- [x] Task deletion removes associated retained history.
- [x] Secrets are excluded from persistent task data.

## M4.5 — Provider Request Safety

**Goal:** Prevent accidental duplicate requests and unintended provider charges.

- [x] Generate unique IDs for provider request attempts.
- [x] Persist submission records before sending requests.
- [x] Track request states: PENDING, SUBMITTED, SUCCEEDED, FAILED and OUTCOME_UNKNOWN.
- [x] Distinguish pre-submission failures from post-submission failures.
- [ ] Use provider idempotency keys when supported.
- [x] Never assume every provider supports idempotency.
- [x] Never automatically resubmit uncertain requests.
- [x] Display uncertain outcomes to the user.
- [x] Require explicit user confirmation before retrying an uncertain request.
- [x] Preserve request-attempt history.

**Policy:** At-most-once automatic provider submission. Task recovery must never blindly repeat a provider request that may already have incurred a charge.

## M4.6 — Agent Capabilities

**Goal:** Give agents the ability to understand and work with real projects.

Capabilities must use the orchestration engine and registered tools. The model must not receive unrestricted direct access to the operating system.

### Multimodal Context and Intent Understanding

**Goal:** Enable Orbit to understand user instructions, pasted content, attached files, code snippets, documents and visual inputs before deciding how to respond or act.

#### Input Understanding
- [x] Interpret natural-language instructions.
- [x] Identify the user's primary intent.
- [x] Distinguish questions, requests, instructions and contextual information.
- [x] Understand follow-up messages in conversation context.
- [x] Resolve references to previously shared files and code.
- [x] Detect ambiguous or incomplete instructions.
- [x] Ask clarifying questions when necessary.

#### Code and Text Understanding
- [x] Understand pasted source code.
- [x] Identify programming languages and file formats.
- [x] Understand code snippets independently of the workspace.
- [x] Identify errors and potential improvements.
- [x] Distinguish code provided for explanation from code intended for implementation.
- [x] Preserve relevant context when users share large code blocks.
- [x] Recognize when pasted content represents an existing project or artifact.

#### File Understanding
- [x] Inspect uploaded files.
- [x] Extract text from PDFs and documents.
- [x] Read source code and configuration files.
- [ ] Parse structured data files.
- [ ] Understand spreadsheets and tabular data.
- [x] Handle large files through targeted retrieval.
- [x] Maintain references to attached files throughout a task.
- [x] Report unsupported or unreadable file formats.

#### Visual Understanding
- [x] Understand uploaded screenshots.
- [x] Analyze code screenshots and error messages.
- [x] Understand diagrams and architectural illustrations.
- [x] Interpret UI designs and mockups.
- [x] Extract relevant information from visual inputs.

#### Intent-to-Action Routing
- [x] Classify requests before execution.
- [x] Distinguish explanation from implementation requests.
- [x] Distinguish code generation from code modification.
- [x] Distinguish file analysis from file creation.
- [x] Determine when workspace access is necessary.
- [x] Determine when external tools are required.
- [x] Route requests to appropriate agents and tools.
- [x] Request clarification when intent cannot be reliably determined.

#### Context Management
- [x] Combine conversation, workspace and attachment context.
- [x] Retrieve relevant context instead of sending entire files unnecessarily.
- [x] Track source references and file locations.
- [x] Preserve context across model switches.
- [x] Prevent unrelated context from contaminating tasks.
- [x] Respect user corrections and updated instructions.

#### Completion Criteria
- [x] Understand pasted code without treating it as a command.
- [x] Answer questions about uploaded documents.
- [x] Analyze screenshots and visual inputs.
- [x] Correctly interpret follow-up instructions.
- [x] Select appropriate actions based on user intent.
- [x] Use available tools when implementation is requested.
- [x] Avoid unnecessary clarification when intent is already clear.

### Project Exploration
- [x] List workspace files.
- [x] Read file contents.
- [x] Search workspace contents.
- [x] Inspect project structure.
- [x] Read dependency manifests.
- [x] Understand project documentation.
- [x] Identify frameworks and runtimes.
- [x] Retrieve relevant workspace context.

### Planning and Reasoning
- [x] Requirement analysis.
- [x] Task decomposition.
- [x] Implementation planning.
- [x] Task dependency identification.
- [x] Progress tracking.
- [x] Plan revision based on execution results.
- [x] Completion verification.

### Code Generation and Modification
- [x] Generate code.
- [x] Generate new files.
- [x] Modify existing files.
- [x] Produce change previews.
- [x] Generate diffs.
- [x] Detect conflicting user modifications.
- [x] Apply approved changes.
- [x] Support rollback.

### Terminal and Testing
- [x] Request terminal operations.
- [x] Request test execution.
- [x] Capture command output.
- [x] Investigate command failures.
- [x] Run approved build operations.
- [x] Verify test results.
- [x] Track command execution history.

### Code Quality
- [x] Error investigation.
- [x] Code review.
- [x] Bug fixing.
- [x] Refactoring.
- [x] Documentation generation.
- [x] Test generation.
- [x] Build verification.

### M4 Capability Completion Criteria
- [x] Agents can explore real projects.
- [x] Agents can plan multi-step tasks.
- [x] Agents can generate and modify code through approved tools.
- [x] Agents can execute approved terminal operations.
- [x] Agents can inspect errors and test results.
- [x] Agents can verify task completion.

## M4.7 — Tool System

**Goal:** Create a controlled interface between model-generated tool requests and actual application operations.

- [x] Implement a tool registry.
- [x] Define tool schemas.
- [x] Validate tool arguments.
- [x] Implement tool execution interfaces.
- [x] Associate tools with permission requirements.
- [x] Return structured tool results.
- [x] Handle tool failures.
- [x] Record tool execution events.
- [x] Prevent unauthorized tool access.
- [x] Support tool cancellation.
- [x] Separate tool definitions from tool implementations.

**Architecture rule:** The model requests tools; the orchestration runtime validates, authorizes and executes them.

## M4.8 — Permission System

**Goal:** Ensure agents operate within explicit user-approved boundaries.

### File Operations
- [x] Require approval before creating files.
- [x] Require approval before modifying files.
- [x] Require explicit confirmation before deleting files.
- [x] Show file previews.
- [x] Show additions and deletions.
- [x] Show diffs for modifications.
- [x] Support per-file approval.
- [x] Support whole-change-set approval.
- [x] Detect files modified after agent inspection.
- [x] Preserve rollback capability.
- [x] Record approval decisions.

### Terminal Operations
- [x] Require approval for every agent-initiated command.
- [x] Display the exact command.
- [x] Display the working directory.
- [x] Explain why the command is requested.
- [x] Require approval for dependency installation.
- [x] Require approval for test execution.
- [x] Require approval for build scripts.
- [x] Require approval for network-accessing commands.
- [x] Prevent hidden or undisclosed command execution.
- [x] Record command approvals and outcomes.
- [x] Support cancellation.

### Workspace Trust
- [ ] Implement workspace trust management.
- [ ] Define workspace-specific permission boundaries.
- [ ] Prevent unauthorized workspace access.
- [ ] Prevent tools from escaping approved workspace boundaries.
- [ ] Record permission decisions.

### Configurable Autonomy
- [ ] Implement Ask Every Time mode.
- [ ] Implement configurable trusted operations.
- [ ] Implement restricted autonomous mode.
- [ ] Define workspace-level autonomy settings.
- [ ] Provide an emergency agent termination control.

**Initial security defaults:**
- File creation: approval required.
- File modification: approval required.
- File deletion: explicit confirmation required.
- Terminal commands: approval required every time.
- No implicit or inherited terminal permissions.
- No unrestricted filesystem access.

## M4.9 — Specialized Agents

**Goal:** Introduce specialized roles using the same central orchestration and tool infrastructure.

- [x] Planner Agent.
- [x] Developer Agent.
- [x] Testing Agent.
- [x] Reviewer Agent.
- [x] Documentation Agent.

Specialized agents must not independently bypass the central task manager, tool registry or permission system.

## M4.10 — Agent Collaboration

- [x] Task delegation.
- [x] Agent communication.
- [x] Central orchestration.
- [x] Shared task context.
- [x] Agent handoffs.
- [x] Conflict detection.
- [x] Task dependency management.
- [x] Agent execution coordination.

## M4.11 — Agent User Experience

- [x] Agent Manager interface.
- [x] Task cards.
- [x] Task progress indicators.
- [x] Execution history interface.
- [x] Live task progress connected to Python events.
- [x] Execution timeline connected to persisted events.
- [x] Task approval interface.
- [x] Change review interface.
- [x] Agent activity notifications.
- [x] Provider request outcome notifications.
- [x] Cancellation controls.
- [x] Recovery and retry interface.

### M4 Completion Criteria
- [x] Assign tasks to agents.
- [x] Agents can plan and execute approved tasks.
- [x] Agents can explore project workspaces.
- [x] Agents can modify project files through approval.
- [x] Agents can run approved tests and commands.
- [x] Users can monitor execution.
- [x] Users can review and approve changes.
- [x] Model switching preserves task context.
- [x] Task history survives service and application restarts.
- [x] Provider requests are protected against automatic duplication.
- [x] Permissions are enforced.
- [ ] Integration and end-to-end tests pass.

---

# Advanced IDE Capability Roadmap

The detailed audit, target boundaries, implementation order, and acceptance tests are in
[docs/ADVANCED_IDE_IMPLEMENTATION.md](./docs/ADVANCED_IDE_IMPLEMENTATION.md),
[docs/ADVANCED_IDE_ARCHITECTURE.md](./docs/ADVANCED_IDE_ARCHITECTURE.md), and
[docs/ADVANCED_IDE_TEST_PLAN.md](./docs/ADVANCED_IDE_TEST_PLAN.md). These are staged capabilities;
existing UI or partial support does not count as completion.

### Track 1 — Language Server Protocol
- [x] Implement bounded JSON-RPC `Content-Length` framing with partial/coalesced frame support.
- [x] Test UTF-8 byte lengths, malformed frames, and message-size limits.
- [x] Define explicit workspace trust, `.orbit.json` configuration, and per-launch native approval.
- [x] Implement server lifecycle, request routing/cancellation, crash reporting, and bounded process output.
- [x] Verify TypeScript Language Server and Pyright protocol behavior against real processes.
- [ ] Verify Monaco document synchronization, diagnostics, and language providers through the Electron UI.
- [ ] Add end-to-end coverage for server restart, approval denial, and workspace-switch/shutdown cleanup.

### Track 2 — Inline AI Editing
- [x] Route chat requests automatically to chat or agents from request intent.
- [x] Add editor/active-selection context to automatically created agent tasks.
- [x] Remove manual coding-action and agent-delegation selection from the normal request flow.
- [ ] Add editor-native inline proposed-edit streaming using existing provider adapters.
- [ ] Stream proposed edits without mutating the live buffer.
- [ ] Reuse diff review and explicit accept/reject; detect stale document versions.
- [ ] Test cancellation, provider errors, malformed output, and context minimization.

### Track 3 — Multibuffer Editing
- [ ] Define source URI/range identity, editability, and navigation semantics.
- [ ] Combine source ranges without losing per-file dirty state, diagnostics, or breakpoints.
- [ ] Resolve rename/delete and overlapping/concurrent source edits.
- [ ] Test save, reopen, conflict, and read-only segments.

### Track 4 — Project Semantic Navigation and Search
- [ ] Specify supported language/index scope, ignore rules, and privacy behavior.
- [ ] Add incremental indexing, invalidation, and workspace-bounded semantic queries.
- [ ] Integrate navigation results with editor locations and stale-index reporting.
- [ ] Test large workspaces, restart/rebuild, cancellation, and no-implicit-upload behavior.

### Track 5 — Agentic Coding Workflows
- [ ] Connect agent tasks to a scoped execution adapter without ambient host access.
- [ ] Enforce separate file, shell, network, Git, and dependency-installation capabilities.
- [ ] Preserve review, approval, audit, cancellation, rollback, and uncertain-outcome handling.
- [ ] Test malicious workspace/model inputs and cross-workspace denial.

### Track 6 — Tasks and Testing
- [ ] Define project task and test-result schemas with workspace/runtime identity.
- [ ] Discover and run approved tasks with output, exit status, duration, and cancellation.
- [ ] Add structured test results and source navigation.
- [ ] Test missing runtimes, malformed configuration, concurrency, and cleanup.

### Track 7 — Debugging
- [ ] Preserve and regression-test the current JavaScript debug workflow.
- [ ] Define explicit adapter discovery/configuration and trust behavior.
- [ ] Add supported language adapters only with lifecycle, source mapping, and isolation tests.
- [ ] Surface startup, disconnect, and cancellation failures and clean up deterministically.

### Track 8 — Git and Worktrees
- [ ] Preserve and regression-test existing Git status, diff, stage, commit, branch, pull, and push.
- [ ] Implement worktree creation, listing, switching, and removal with dirty-buffer safeguards.
- [ ] Report conflict, authentication, and partial-operation failures explicitly.
- [ ] Test destructive actions, repository boundaries, and real remotes where available.

### Track 9 — Extension Ecosystem
- [ ] Define a versioned extension API and compatibility policy.
- [ ] Design isolated execution and runtime enforcement of declared permissions.
- [ ] Add resource limits, revocation, crash handling, and deterministic disposal.
- [ ] Verify extensions cannot access undeclared capabilities, secrets, or arbitrary host files.

### Track 10 — Remote Development
- [ ] Decide remote workspace identity, supported connection protocol, and authentication.
- [ ] Implement an authenticated connection manager and versioned environment contract.
- [ ] Add scoped remote files, terminal, tasks, cancellation, and disconnect recovery.
- [ ] Test identity binding, authorization, transport failure, and cross-workspace denial.

### Track 11 — Dev Containers
- [ ] Decide supported container engine/configuration and image trust policy.
- [ ] Implement container lifecycle and workspace-scoped mounts/runtime operations.
- [ ] Integrate terminal, tasks, and debugging with visible environment identity.
- [ ] Test startup/build failures, cancellation, isolation, and deterministic cleanup.

### Cross-track gates
- [ ] Resolve the mismatch between the current Electron/Monaco app and proposed Code - OSS architecture.
- [ ] Define shared workspace/environment contracts, authorization, cancellation, resource limits, and diagnostics.
- [ ] Complete dependency provenance/license review before adding or bundling components.
- [ ] Update architecture, user documentation, and end-to-end tests for each verified capability.

---

# M5 — Advanced IDE Ecosystem

**Goal:** Expand the IDE into a complete development platform.

### Extension System
- [x] Extension registry and manifest architecture.
- [ ] Extension API and sandboxed runtime.
- [x] Extension discovery.
- [x] Extension installation.
- [x] Extension removal.
- [ ] Extension management UI verified end-to-end.
- [ ] Enforce declared extension permissions at runtime; manifest validation alone is not enforcement.
- [x] Extension documentation.

### Project Management
- [x] Project templates.
- [x] Project initialization.
- [x] Custom project configurations.
- [ ] Multi-root workspaces.
- [x] Workspace profiles.
- [ ] Project-specific settings.

### Advanced AI
- [x] Project memory.
- [x] Persistent architectural context.
- [x] Codebase indexing.
- [ ] Semantic code search.
- [x] AI workflow automation.
- [x] Custom agent workflows.
- [x] Reusable agent instructions.

### Remote Development
- [ ] Remote workspace architecture.
- [ ] SSH connectivity.
- [ ] Remote terminal.
- [ ] Remote file operations.
- [ ] Remote development environments.

### Collaboration
- [ ] Shared workspaces.
- [ ] Real-time collaboration.
- [ ] Shared editing.
- [ ] Collaborative AI sessions.
- [ ] User presence.
- [ ] Team permissions.

### M5 Completion Criteria
- [ ] Extensions can be managed.
- [ ] Projects can use custom templates.
- [ ] AI retains useful project context.
- [ ] Remote development is supported.
- [ ] Collaboration architecture is functional.

---

# M6 — Production and Distribution

**Goal:** Prepare the application for real-world use and distribution.

### Security
- [ ] Electron security review.
- [x] Secure IPC boundaries.
- [x] Secure local API authentication.
- [x] Credential protection.
- [x] Workspace isolation.
- [x] Agent permission enforcement.
- [x] Terminal execution safeguards.
- [x] Dependency vulnerability checks.
- [ ] Security testing.

### Performance
- [ ] Application startup optimization.
- [x] Lazy-load Monaco and the AI panel; latest built main chunk is 853.61 kB raw / 237.32 kB gzip, Monaco view is 4,101.88 kB raw / 1,048.22 kB gzip, and the separate TypeScript worker is 6,963.02 kB raw.
- [ ] Profile cold-start and worker memory before further splitting; do not manually split Monaco/TypeScript workers without editor regression tests.
- [ ] Memory optimization.
- [ ] Editor performance testing.
- [ ] Large workspace testing.
- [ ] Background task management.
- [ ] Resource monitoring.
- [ ] Python service resource management.

A local 10,000-flat-file workspace tree scan took 159 ms and increased Node heap by 2.15 MB. This excludes React rendering, nested trees, editor models, and full application memory; large-workspace testing remains incomplete.

### Reliability
- [x] Error reporting.
- [ ] Crash handling.
- [x] Logging infrastructure.
- [ ] Application recovery.
- [x] Python service recovery.
- [x] Automated tests.
- [x] Integration tests.
- [ ] End-to-end tests.
- [x] Provider failure testing.
- [x] Interrupted-task recovery testing.
- [x] Atomically persist workspace/session snapshots without concurrent-update loss.
- [x] Mark submitted agent requests outcome-unknown after restart; never resubmit automatically.
- [ ] Verify integrated Windows PTY interaction and deterministic ConPTY cleanup.
- [ ] Recover unsaved editor buffers after an application or renderer crash.
- [ ] Provide tested renderer recovery without losing unsaved work.

### Distribution
- [ ] Windows packaging.
- [ ] Windows installer.
- [ ] Python service packaging and lifecycle management.
- [ ] Application signing.
- [ ] Automatic updates.
- [ ] Release management.
- [ ] User documentation.
- [ ] Installation documentation.

Windows packaging, installer, signing, and public distribution remain gated by the legal and artifact review in ADR 0006. Do not acquire or bundle additional upstream components or dependencies before that review.

### Future Platform Support
- [ ] Linux support.
- [ ] macOS support.

### M6 Completion Criteria
- [ ] Stable Windows release.
- [ ] Secure application configuration.
- [ ] Installer tested.
- [ ] Update mechanism tested.
- [ ] Core features tested.
- [ ] Documentation published.

---

# M7 — Programming Practical Examination Environment

**Active product milestone:** make Orbit an excellent desktop Programming Practical examination and practice environment. Reuse the existing Electron, Monaco, workspace, terminal, output, and execution infrastructure. AI sidebar and autonomous-agent enhancements are deferred secondary work; their existing implementation is retained.

## M7.1 — Practical Dashboard

- [x] Starter Practice Exercise catalog and course filter on the default Welcome view.
- [x] Workspace entry points and recent workspace list.
- [x] Per-profile local JSON catalog and attempt data; locally computed progress/report values.
- [ ] Institution-shared courses, cross-device attempts, and institution-wide reporting.

## M7.2 — Examination Workspace

- [x] Practical Question/instructions panel beside Monaco.
- [x] Reused Monaco editor and integrated Output/Terminal panel.
- [x] Countdown timer and run control.
- [x] Visible Test Case fixtures displayed in the question panel.
- [x] Confirmed submission and time-expiry submission in the local prototype.
- [x] Multi-question navigation and resizable examination panels.
- [ ] Initialize the room countdown from exam-level duration; the current room uses its first question's duration.
- [ ] Live-verify persisted layout and multi-question timing in the Electron UI.

## M7.3 — Practical Question Management

- [x] Local starter questions with description, language, constraints, sample I/O, starter file, marks, and grading criteria.
- [x] Local JSON authoring/import, course/exam grouping, starter files, visible and hidden test-case storage.
- [ ] Centralized question/test-case persistence and author/tenant permissions.

## M7.4 — Code Execution and Evaluation

- [x] Reuse runtime detection, saved workspace files, `runProgram`, streamed output, and clear process exit/error output.
- [x] Python-only temporary-process evaluation with input injection, output/timeout bounds, result classification, and scoring.
- [x] Hidden tests are withheld from renderer catalog reads and evaluated on submission.
- [ ] Introduce OS-level isolation; reduced environment/temp files are not a security sandbox.
- [ ] Live-verify grading and submission flows in Electron.

## M7.5 — Examination Management

- [x] In-app countdown and debounced autosave for active practice.
- [x] Local submission confirmation, time-expiry handling, and atomic per-profile attempt tracking.
- [ ] Server-authoritative sessions, room schedules, attempt limits, and cross-device state.

## M7.6 — Results and Performance

- [x] Local scores, test summaries, grading feedback, attempt history, and computed topic-level reports.
- [ ] Centralized instructor reports and durable institution-level history.

## M7.7 — UI Polish and Reliability

- [ ] Validate Examination Workspace on typical laptop sizes and keyboard-only workflows.
- [x] Add practical-flow error handling, local persistence, and focused evaluator/catalog/report tests.
- [ ] Complete actual Electron end-to-end tests, renderer crash recovery, and laptop/accessibility validation.
- [ ] Keep grading support explicitly Python-only until additional graders and runtime tests are implemented.

## M7.8 — User Accounts & Role-Based Access

- [x] Add Neon Auth email/password sign-in and account creation, with conditional email-code verification.
- [x] Gate Home/Dashboard on the SDK session, restore/revalidate the session, and provide logout.
- [ ] Live-verify registration, login, verification delivery, logout, expired sessions, and persistence across Electron restarts.
- [ ] Provision application profiles and roles for **Lecturer** and **Student**; role authorization is not implemented.
- [ ] Route users to role-specific default dashboards after login (Lecturer Dashboard vs. Student Practical Dashboard).
- [ ] Enforce role-based authorization on all exam creation, room management, and submission-viewing actions.
- [ ] Select and implement a supported native social-auth flow; the official Better Auth Electron integration requires custom server configuration unavailable on Neon Managed Auth.

## M7.9 — Exam Rooms, Deep Links & Join Codes

- [x] Add a local catalog ID/code lookup screen; password-marked rooms currently accept any non-empty password text.
- [ ] Allow lecturers to create and publish exams, tests, or quizzes with a unique generated **room code** (e.g., `ORB-4829`) and a shareable deep link (`orbit://join/ORB-4829`).
- [ ] Register Electron custom protocol handling (`orbit://`) so clicking an exam link opens Orbit directly to the exam lobby.
- [ ] Add a **Join Exam** input on the Student Dashboard to enter a room code directly inside the app.
- [ ] Add an exam lobby/waiting screen showing room status (scheduled, open, closed), instructions, rules, and attempt readiness before starting.
- [ ] Allow lecturers to view joined students, live session status, and collected submissions per room.

## M7.10 — Timers, Scheduling & Exam Restrictions

- [x] Add a client-side countdown and local time-expiry submission path. It is not server-authoritative and currently starts from question duration.
- [ ] Add lecturer-configurable **duration timer** (per-exam or per-question) and optional **open/close schedule window** (late-join cutoff).
- [ ] Add configurable exam restrictions toggled per quiz/exam:
  - [ ] Attempt limits (single attempt vs. allowed retries).
  - [ ] Disable AI assistant and agent features for the duration of the session.
  - [ ] Restrict external terminal/shell commands or limit execution to the test runner only.
  - [ ] Lock workspace navigation to the exam's starter files (prevent browsing unrelated local folders).
  - [ ] Optional copy/paste, tab-switch, or window-focus-loss detection and warning/logging.
- [ ] Display active rules and restrictions clearly to students before they start the exam.
- [ ] Auto-lock editor and trigger time-expiry submission cleanly when the timer ends or the room closes.

---

# Engineering Principles

1. Build independent modules with clear responsibilities.
2. Keep Electron main and renderer processes separated.
3. Use secure IPC communication.
4. Use a versioned and authenticated local API between Electron and Python.
5. Keep Electron responsible for desktop integration and provider credential ownership.
6. Keep Python responsible for agent orchestration, execution and task persistence.
7. Avoid unnecessary backend complexity.
8. Keep AI providers independent of the editor and agent orchestration.
9. Make the agent runtime model-independent.
10. Preserve task context when switching models.
11. Persist task history locally and support recovery.
12. Never persist provider credentials in the Python service database.
13. Never blindly repeat an uncertain provider request.
14. Require explicit permission for sensitive operations.
15. Treat model tool calls as requests, not executable commands.
16. Enforce permissions centrally in the tool execution layer.
17. Require approval for file changes and agent-initiated terminal operations by default.
18. Write tests as functionality is introduced.
19. Update documentation when architecture changes.
20. Do not implement future milestones prematurely.
21. Do not mark a task complete without verification.

---

# Current Development Status

| Milestone | Status |
|---|---|
| M0 — UI Foundation | Implemented — production build passes; latest Electron renderer startup is blocked by an OOM diagnostic |
| M1 — Core Editor | Implemented — workspace, editor and search functionality; further end-to-end coverage required |
| M2 — Developer Environment | In progress — terminal, execution, Git, and debugging foundations exist; LSP transport is tested, but external server integration and live acceptance remain |
| M3 — AI Assistant | Implemented — existing provider integrations, chat and project-aware coding actions |
| M4 — Autonomous Agents | In progress — Python service scaffold and architecture decisions established; implementation and verification of agent infrastructure and capabilities remain |
| M5 — Advanced Ecosystem | In progress — templates, project memory, configuration, and extension registry foundations exist; lifecycle and runtime work remains |
| M6 — Production | In progress — targeted recovery/security improvements; startup, crash recovery, security audit, E2E, performance, and distribution work remains |
| M7 — Programming Practical Examination Environment | **Active / not release-ready** — local catalog, Python grading, submissions, and reports exist; central persistence/auth, secure rooms, timer correctness, and live desktop acceptance remain incomplete |

---

# Immediate Next Steps

1. [x] Align product documentation and architecture around the implemented local practical prototype.
2. [x] Fix the Neon sign-up message type error and add credential filtering to child environments.
3. [ ] Diagnose the renderer OOM and achieve a stable, non-blank Electron cold start.
4. [ ] Live-verify dashboard, editor, execution, practical evaluation, timer, submission, and auth workflows.
5. [ ] Correct exam timer initialization and implement real room password/session authorization.
6. [ ] Decide and approve server-side practical persistence/auth design; only then plan migrations from local JSON.
7. [ ] Define and implement operating-system isolation for untrusted grading submissions.
8. [ ] Add hosted integration/E2E coverage, accessibility checks, crash recovery, and Windows distribution validation.
9. [ ] Revisit AI sidebar and autonomous-agent enhancements only after the M7 core workflow is stable.

---

# Project Philosophy

Build a beautiful editor first.

Make it a powerful development environment second.

Make it intelligent third.

Make it autonomous last.

**Architecture principle:** The AI model provides reasoning, the Python runtime orchestrates tasks, the tool system performs actions, the permission engine controls access, and Electron provides the desktop experience.

Every milestone should leave the application in a working, testable state.