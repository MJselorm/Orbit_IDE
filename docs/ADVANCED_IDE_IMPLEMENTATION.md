# Advanced IDE Implementation Roadmap

> **Historical/deferred roadmap.** This document records advanced IDE and AI capability work. The active product milestone is M7 in [TODO.md](../TODO.md): Programming Practical Examination Environment. Do not prioritise the tracks below over the practical dashboard, Examination Workspace, Test Case evaluation, submission, and Performance Reports.

## Scope and audit rules

This roadmap converts the requested Zed-inspired expansion into eleven capability tracks. A checked item means its behavior is implemented and verified; a UI surface, design document, or existing partial implementation is not sufficient. Status reflects the current repository, not the aspirational architecture in `ARCHITECTURE.md`.

The shipped IDE is an Electron, React, TypeScript, Monaco, and xterm.js application. The Python/FastAPI service currently manages agent tasks and provider requests; it does not own editor processes or workspace tools. `docs/architecture/ide.md` describes a future Code - OSS-based direction, which is not the current runtime. Resolve that product/architecture divergence before any upstream migration or packaging work.

| Track | Capability | Current evidence | Status |
|---|---|---|---|
| 1 | Language Server Protocol | Electron main-process manager launches approved TypeScript Language Server/Pyright processes; Monaco providers and diagnostics are wired through the typed preload bridge. Real-server manager tests pass; the full renderer-to-server Electron workflow is not yet verified. | In progress |
| 2 | Inline AI editing | Chat requests now route automatically to chat or Agents, with active selection context and approval-gated file/command actions. Editor-native inline prompt/streaming proposal UI is not verified. | Partial |
| 3 | Multibuffer editing | Multiple file tabs exist; no combined, editable multi-file buffer or cross-file editing surface. | Missing |
| 4 | Project-wide semantic navigation and search | Workspace text search and bounded AI context retrieval exist; no semantic index or language-aware cross-project search. | Partial |
| 5 | Agentic coding workflows | Durable Python agent tasks, approval records, and task UI exist. The agent service has no workspace file or shell tools; desktop-side AI proposals are separate. | Partial |
| 6 | Integrated tasks and test workflows | Real terminals and supported-file execution exist. No unified task discovery, test explorer, or structured test-result model is verified. | Partial |
| 7 | Debugging | A Node.js debug adapter supports selected JavaScript DAP operations. Other languages and general adapter discovery are not supported. | Partial |
| 8 | Git and worktree workflows | Repository status, diffs, stage/commit, branches, pull/push, and history exist. Worktree management and richer review workflows are absent. | Partial |
| 9 | Extension ecosystem | Local metadata registry, install/remove approval, and management listing exist. Extensions cannot execute code; there is no extension API host or runtime permission enforcement. | Partial |
| 10 | Remote development | No remote connection manager, authenticated remote runtime, remote filesystem, or remote terminal. | Missing |
| 11 | Dev Containers | No container lifecycle, workspace attachment, or container-scoped tools/runtime. | Missing |

These tracks are multi-milestone work. Do not mark an entire track complete when only its first foundation or UI is present.

## Dependency order

1. **Contracts and safety foundations:** decide current product direction; version the editor/service/environment boundaries; define workspace identity, cancellation, limits, logging, approval, and trust behavior.
2. **LSP foundation:** implement and test JSON-RPC framing; then server lifecycle, document synchronization, request cancellation, diagnostics, provider mapping, restart behavior, and language-server integration tests. Never launch a workspace-declared executable silently.
3. **Editor interaction:** build inline AI edits on existing provider and change-review services; preserve buffer identity and dirty-state semantics before adding multibuffer editing.
4. **Workspace intelligence and agent tools:** establish incremental indexing and semantic navigation; only then connect agent tools through the existing approval and workspace-boundary enforcement. Keep agent credentials and provider calls in their existing owners.
5. **Local developer workflows:** unify tasks, tests, debugging, and Git/worktree operations around explicit, cancellable runtime contracts. Existing terminal and Git behavior must continue to work.
6. **Extension execution:** approve the extension API, isolation model, permission enforcement, and dependency/license review before enabling code execution.
7. **Remote and container environments:** establish the execution-environment contract and workspace identity first; then add authenticated remote connections and container adapters, with server-side authorization and explicit lifecycle/recovery.

Tracks may be developed independently only after their shared contracts are stable. Remote, container, extension-runtime, and agent-tool execution are security-sensitive gates, not UI-only milestones.

## Implemented increment

The LSP implementation now includes bounded JSON-RPC framing, server configuration and approval, process lifecycle and recovery, document synchronization, and Monaco providers for completion, hover, definitions, references, rename, code actions, formatting, and signature help. TypeScript Language Server and Pyright communicate successfully in manager-level integration tests. Process ownership stays in Electron main; renderer calls use validated IPC and workspace-scoped file edits.

The LSP track remains in progress: a full Electron user journey has not yet verified approval dialogs, Monaco provider results, diagnostic markers, restart behavior, and cleanup together. Do not mark the track complete until that end-to-end check passes.

## Completion gates

- Every capability has explicit behavior, error, security, and recovery contracts.
- Renderer requests pass through typed preload/main-process boundaries; untrusted workspace or model data cannot grant authority.
- Each meaningful user behavior has focused tests, including cancellation, failure, and boundary cases.
- Existing editor, terminal, Git, and agent workflows remain covered by regression tests.
- No new dependency or upstream component is acquired before the applicable provenance and license review.
- Update the architecture and user-facing documentation alongside verified implementation.
