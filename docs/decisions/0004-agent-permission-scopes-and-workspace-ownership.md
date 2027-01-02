# ADR 0004: Centralize Agent Permissions and Model Workspace Ownership

- **Status:** Proposed; policy precedence and administration remain open.
- **Date:** 2026-12-06

## Context

The product direction is fully autonomous operation with configurable permissions at global application, project, and individual-agent scopes. Both individual developers and teams are primary users. Autonomous execution must not provide unrestricted host access, and sensitive actions require explicit policy.

## Decision

Use a centralized Agent Permission Engine as the authorization decision point for tools and agent actions. Evaluate the principal, individual/team workspace ownership, workspace trust, requested capability, target environment, and applicable policy at execution time. Require tool/runtime adapters to revalidate authorization immediately before side effects. Provide explicit allow, deny, and approval-required outcomes, audit decisions/outcomes, and an emergency cancellation path.

Policies must cover file read, file create/modify, deletion, terminal commands, dependency installation, network access, browser automation, Git operations, deployment, and environment-variable/secret access. Autonomy may remove per-action prompting only where explicit policy permits. It cannot broaden capability, bypass workspace trust, or escape local/remote execution boundaries. Team-owned workspace policy cannot be weakened by an individual agent.

## Workspace ownership

Every workspace has an explicit individual or team owner scope and an authorized acting principal. A team workspace requires membership/role authorization; its policy and audit boundary are distinct from an individual member's preferences. A path, remote connection, or cached client state is not proof of ownership or authorization.

## Consequences

- Permission policy remains centralized even when tool implementations execute in different local/remote adapters.
- Global/project/team/agent precedence, conflict resolution, editable authorities, and safe defaults must be specified before implementation; until then, fail closed.
- A capability being present in an environment is not permission to use it.
- Emergency cancellation propagates through orchestration and the execution adapter but cannot undo already completed external side effects.
- Auditing must record enough principal/workspace/environment/policy context to explain decisions while minimizing sensitive content.

## Alternatives considered

- **Let each agent decide its own permissions:** rejected because it permits inconsistent enforcement and self-escalation.
- **Treat autonomous mode as blanket approval:** rejected because autonomy must remain configurable and bounded by policy/isolation.
- **Use the IDE UI as the enforcement point:** rejected because the UI is not a trusted security boundary.

## Open decisions

Policy precedence (including team policy), administrative roles, trusted workspace enrollment, approval expiration/scope, policy change during a run, audit retention/access, and emergency cancellation semantics for disconnected remote environments.

## Revisit when

Product requirements or threat modeling require additional policy scopes, principals, capabilities, or enforcement boundaries.
