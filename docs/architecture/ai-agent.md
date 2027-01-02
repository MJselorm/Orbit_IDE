# AI Agent Architecture

> **Secondary/deferred subsystem.** AI capabilities remain part of Orbit's architecture but are temporarily deprioritised. The primary development focus is the programming practical examination environment. The design below is retained for future optional support and must not be treated as the active roadmap.

## Components and ownership

The AI service owns agent orchestration, run state, bounded context, cancellation, and event emission. Agent definitions express task behavior; they do not hold ambient tool or provider authority. The model gateway performs model I/O. The tool registry describes available operations; the centralized Agent Permission Engine authorizes each operation; the Execution Environment Interface dispatches only approved actions to local or remote runtime adapters.

The initiating principal can be an individual or a member acting in a team-owned workspace. Every run binds the principal, workspace owner, project policy, agent identity, and target environment. A remote connection or runtime failure must not silently fall back to local execution (or another environment).

## Run lifecycle

`accepted → validated → running/planning → awaiting approval (when required) → executing authorized step → streaming progress → completed | cancelled | denied | timed out | failed`

Every transition has a correlation/run ID, explicit result/error, configured limits, and observable audit events. The lifecycle must reject invalid transitions and clean up resources after terminal states. The run is bound to an immutable environment/workspace identity for its lifetime; changing environments requires an explicit new or safely resumed run with policy re-evaluation.

## Configurable autonomy and permissions

Autonomy is configurable at three scopes: global application policy, project/workspace policy, and individual-agent policy. A central engine computes effective decisions; each operation is evaluated at execution time. Precedence, inheritance, conflict resolution, policy editing authority, and team overrides are outstanding technical decisions and must be specified before implementation. Missing, stale, or contradictory policy fails closed.

The engine governs file reads; file creation/modification; deletion; terminal commands; dependency installation; network; browser automation; Git operations; deployments; and access to environment variables/secrets. Policy can allow, deny, or require approval with capability-specific scope, time limits, and trusted-workspace restrictions. An agent request cannot widen policy. Fully autonomous operation means actions may proceed without per-action prompting only where explicit policy permits; it does not mean unrestricted host access.

Sensitive capabilities—especially deletion, arbitrary terminal execution, dependency installation, network access, deployment, and secrets access—must have explicit configuration and may require approval or stronger isolation regardless of general autonomy settings. Emergency cancellation must be reachable from the IDE and service/runtime control plane, propagate to active work, and be recorded. Cancellation cannot promise rollback of external side effects already completed.

## Execution environments

Agents consume a common Execution Environment Interface for declared capabilities, scoped file/process operations, cancellation, and bounded results. Local and future remote adapters implement the contract. The permission engine evaluates both requested capability and environment-specific boundaries. A capability reported as available does not constitute permission to use it.

## Individual and team policy

Individual-owned workspaces use the user's global and project settings. Team-owned workspaces add team policy and membership authorization; team rules cannot be bypassed by a local agent setting. The final global/project/team/agent precedence and who may edit each scope require an ADR before implementation. Audit records identify the principal and ownership scope without unnecessarily retaining workspace content.

## Safety and boundedness

Treat prompts, retrieved workspace content, provider output, and tool output as untrusted. Validate structured output against schemas. Enforce request budgets, deadlines, concurrency limits, output size limits, cancellation propagation, and retry policy. A model-proposed action is only a proposal; policy and required user approval are checked at execution time. Local and remote runtimes must apply workspace scope and operation limits independently of model instructions.

## Context and persistence

Provide only user-selected, task-relevant context. Minimize and redact sensitive data as policy requires. Persist run history only under an explicit retention and deletion policy. Do not assume agents can communicate or share state unless an explicit contract provides that capability.

## Validation

Test lifecycle transitions, cancellation races, malformed model output, timeouts, provider outages, tool denials, duplicate events, and partial completion. Also test policy scope/inheritance, environment binding, team ownership, denied capabilities, remote disconnects, and emergency cancellation before enabling autonomous workflows.
