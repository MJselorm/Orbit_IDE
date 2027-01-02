# Tool Execution Architecture

> **Secondary/deferred subsystem.** This document concerns future AI-agent tool execution. It does not describe the practical code-run path, which already uses Electron's scoped local execution infrastructure. AI-agent tool expansion is deferred while M7 Programming Practicals is active.

## Components

Tool contracts describe name, version, validated arguments, required capabilities, target environment, and bounded result types. The registry makes declared tools discoverable. The centralized Agent Permission Engine evaluates principal, individual/team workspace ownership, global/project/agent policy, environment scope, requested capability, risk, and approval. The executor revalidates the decision at the point of use and delegates through the Execution Environment Interface to a constrained local or remote adapter.

## Execution sequence

1. Receive a model or user-proposed tool request.
2. Validate tool identity, version, and arguments.
3. Resolve the run's principal, workspace owner (individual/team), trusted workspace, and bound environment.
4. Evaluate the effective global, project/workspace, team, and agent policy for this capability; deny by default when context is missing or policy evaluation fails.
5. Obtain explicit, scoped approval when configured or required by the capability's risk policy.
6. Re-check authorization, approval validity, environment identity, and cancellation immediately before execution.
7. Dispatch only through the selected environment adapter; enforce time, memory, path, network, and output bounds in that environment.
8. Record a redacted decision/execution audit event and return bounded output or a typed error.

The effective policy system must define decisions for file reading, file create/modify, deletion, terminal commands, dependency installation, network, browser automation, Git operations, deployment, and environment-variable/secret access. Autonomy settings can reduce prompts only within an explicitly allowed scope; they cannot bypass trusted-workspace checks, environment boundaries, or higher-level denial. Emergency cancellation propagates to the run, tool executor, and environment adapter.

## High-risk adapters

Filesystem read/write/delete, shell/process, dependency installation, network, browser, Git mutation, deployment, and secrets access have distinct threat models. Do not implement shell or browser access as a generic unrestricted command. Workspace operations must account for canonical paths, symlinks, races, and user edits. Remote execution adds peer authentication, transport confidentiality/integrity, environment identity, remote authorization, disconnection, and cancellation requirements. Tool output is untrusted and may contain prompt injection or secrets.

## Audit and tests

Audit events capture principal, workspace ownership, environment, policy version/scope, authorization decision, approval, outcome, and cancellation without retaining unnecessary source content or secrets. Test each capability's allow/deny/approval paths, policy precedence, path traversal, symlink escapes, approval scope/expiry, concurrent policy changes, remote disconnection, emergency cancellation, output truncation, and executor failures.
