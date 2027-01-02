# Advanced IDE Architecture

> **Architecture context, not the active product plan.** Orbit's current product priority is the Programming Practical examination environment described in [ARCHITECTURE.md](../ARCHITECTURE.md). AI/agent, remote, and advanced IDE work below is retained as proposed or deferred context.

## Current system and audit finding

The running desktop application is an Electron main process with a secure preload bridge and a React/TypeScript renderer. Monaco provides the editor and TypeScript/JavaScript worker; xterm.js displays PTY sessions. The Electron main process owns workspace filesystem, terminal, Git, execution, debug, credentials, and provider operations. A separate local Python/FastAPI service owns durable agent-task lifecycle and provider request orchestration. The agent service currently has no filesystem or shell tools.

This differs from `ARCHITECTURE.md` and `docs/architecture/ide.md`, which describe a target Code - OSS workbench and VS Code extension API. Treat those documents as proposals, not evidence that the upstream workbench, extension host, remote API, or execution-environment abstraction is present. Select and document one product direction before migrating or duplicating workbench capabilities.

## Target component boundaries

```text
React/Monaco renderer
  ├─ editor models, tabs, inline interactions, diagnostics presentation
  └─ typed preload API; no direct Node.js or process access
       │
Electron preload + main process
  ├─ validated IPC, workspace identity, dialogs, user approvals
  ├─ local LSP process lifecycle and bounded JSON-RPC transport
  ├─ local terminal, task, debug, Git and filesystem adapters
  └─ provider credentials and existing AI provider adapters
       │ authenticated, versioned contract
Python/FastAPI agent service
  ├─ task lifecycle, persistence, orchestration
  └─ future tools invoke a scoped, authorized execution adapter

Future adapters (not implemented)
  ├─ remote connection manager → authenticated remote execution environment
  └─ Dev Container adapter → isolated container execution environment
```

The renderer is a client, not a security authority. User approval dialogs indicate intent but are not a substitute for main-process validation or service-side authorization. Workspace configuration, model output, LSP messages, extension code, and remote responses are untrusted inputs.

## LSP transport and lifecycle

The implementation uses bounded UTF-8 `Content-Length` framing and a main-process manager for process launch, initialization, request correlation, notifications, cancellation, diagnostics, crash reporting, and teardown. TypeScript Language Server and Pyright are the initial servers; both require workspace trust and explicit launch approval. `.orbit.json` may configure a server but cannot authorize its execution. Server processes are started directly, without a shell, with a restricted environment.

The typed preload bridge exposes document lifecycle and supported LSP requests to Monaco providers. Workspace document URIs are resolved in main, and rename/code-action edits are rejected if they target outside the open workspace. The renderer maps diagnostics and completion, hover, definition, references, rename, code action, formatting, and signature-help results.

The integration still requires an Electron end-to-end pass: verify real provider responses and diagnostics in the editor, approval/denial UX, restart and crash recovery, and workspace-close/shutdown cleanup together. Do not treat manager-only real-server tests as verification of the full UI boundary.

Do not add a protocol dependency until its provenance and license have been reviewed. Do not use a custom protocol shim as a reason to omit the protocol's required semantics.

## Editor and AI integration

Inline AI editing should call the existing provider boundary and reuse the existing diff/approval workflow. Requests must identify the active workspace, document version, selection, and explicit context. A response is a proposal, never a direct write. Reject stale results or show a rebase/conflict review if the source document changed while the request was in flight.

Multibuffer editing is a distinct editor-model capability, not a larger chat transcript. Each displayed segment needs a stable source URI and range, read-only/edit semantics, navigation back to the source, and correct dirty-state/save behavior. Cross-file changes must continue to use explicit review and atomicity rules.

## Workspace intelligence and agents

Search should progress from current text retrieval only after specifying indexing, invalidation, ignored files, symlinks, size limits, and privacy boundaries. Semantic indexes are workspace-scoped and rebuildable; they must not silently transmit source to a provider.

Agent tools must remain behind the existing service authorization and approval system. Add a scoped execution-environment adapter rather than giving the Python service ambient host access. File, shell, network, Git mutation, and dependency installation require separate capabilities, explicit authorization, cancellation, bounded results, and audit records.

## Local, remote, and container environments

Represent environment identity, workspace root, capabilities, operations, cancellation, and typed failures through a versioned contract. Local execution is the first adapter. A remote adapter must authenticate the peer, bind it to a workspace and principal, protect transport, reauthorize every operation remotely, and handle disconnection/uncertain outcomes explicitly. A Dev Container adapter must verify the selected image/configuration, expose container lifecycle state, and scope workspace mounts and tools. Neither remote nor container functionality is currently implemented.

## Extension runtime and plugins

The current registry is metadata-only. Executable extensions require a versioned API, extension identity and permissions, process isolation, resource limits, capability mediation, API compatibility, and revocation/disposal behavior. Manifest declarations alone are not authorization. Do not load extension code into the Electron main process or renderer.

## Cross-cutting requirements

- Keep IPC narrow, validated, sender-owned, and typed; do not expose raw `ipcRenderer` or Node APIs.
- Scope paths using canonical roots; consider symlinks and time-of-check/time-of-use races.
- Bound messages, files, process output, index size, concurrency, and time.
- Make cancellation and teardown observable and deterministic.
- Keep secrets out of renderer state, process environments where not needed, logs, and persisted task records.
- Preserve the distinct ownership of Electron provider credentials and Python task state.
- Record only reviewed data in diagnostics; make external context transmission explicit.
- Maintain keyboard accessibility and existing themes/panel sizing in added workbench UI.

## Architecture decision record backlog

Before implementation crosses these boundaries, decide: actual workbench foundation; supported LSP server configuration and consent UX; extension isolation strategy; permission-policy precedence; semantic index storage and privacy; local/remote workspace identity; remote protocol/provider; container engine support; and data retention/audit requirements. Keep unresolved choices explicit rather than selecting a backend or granting authority by implication.
