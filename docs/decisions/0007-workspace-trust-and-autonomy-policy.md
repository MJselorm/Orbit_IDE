# ADR 0007: Workspace Trust and Configurable Autonomy

- **Status:** Proposed — approval required
- **Date:** 2026-12-16

## Context

Orbit can currently require approval for file changes and commands, validate workspace paths, and record
action decisions. It does not yet have a centralized workspace-trust or configurable-autonomy policy.
Imposing such policy now would require unresolved ownership and precedence decisions.

## Required decisions

The following decisions require explicit user approval:

1. **Workspace trust enrollment:** Is trust granted only after an explicit workspace-specific prompt,
   inherited from a trusted parent folder, or managed by an administrator?
2. **Policy precedence:** Which scope wins for individual and team workspaces:
   team policy, workspace policy, global policy, or agent policy?
3. **Autonomy mode:** Should `Ask Every Time`, `Restricted`, or `Trusted Operations` be the default?
4. **Trusted operations:** Which operations may run without per-action prompts, and for how long?
5. **Emergency cancellation:** Who may invoke it, and is cancellation global or workspace-scoped?

## Recommended safe default

- Ask Every Time is the default for file modification, file deletion, terminal commands, dependency
  installation, network access, deployments, and secret access.
- Workspace trust is explicit and workspace-specific.
- Team policy cannot be weakened by individual or agent settings.
- Missing, stale, contradictory, or unverifiable policy fails closed.
- Restricted autonomous mode may only relax prompts for explicitly allowlisted read and verification
  operations within an already trusted workspace.

## Alternatives

1. **Explicit trust only:** strongest safety, more prompts.
2. **Trusted-folder inheritance:** convenient, but requires secure canonical-path and parent-boundary rules.
3. **User-policy precedence:** easiest for individual use, but unsafe for team-owned workspaces.
4. **Team-policy precedence:** safest for team ownership, but may surprise individual users.

## Implementation blocked until approval
Do not implement workspace-trust inheritance, policy precedence, broad trusted-operation exemptions,
or configurable autonomous-mode selection until an approved alternative resolves workspace enrollment
and ownership precedence.

Independent permission enforcement, specialized roles, task coordination, M4.11 UX, M5, and M6 work
may continue unless it depends on the blocked policy decisions.
