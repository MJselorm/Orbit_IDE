# ADR 0003: Use a Unified Execution Environment Interface

- **Status:** Proposed; contract and remote security details remain open.
- **Date:** 2026-12-06

## Context

The product must support local development workspaces and future remote development environments with consistent agent interaction. No remote infrastructure provider is selected. Host-specific runtime behavior must not leak into agent policy or silently change where work executes.

## Decision

Define a common Execution Environment Interface for environment identity, declared capabilities, scoped workspace/process operations, cancellation, and bounded results. Implement environment-specific local and future remote runtime adapters. Bind every agent run to an explicit workspace and environment; do not silently fail over between environments. Place future remote connection lifecycle and security responsibilities in a Remote Connection Manager, without selecting its protocol, provider, or identity vendor in this ADR.

## Consequences

- The interface describes capability and execution semantics, not authorization; the Agent Permission Engine separately decides whether an operation is allowed.
- Local adapters must remain scoped to trusted, explicitly selected workspaces and must not imply unrestricted host access.
- Remote adapters must authenticate the peer, protect transport confidentiality/integrity, bind identity to the remote workspace, re-enforce policy at execution, and define disconnection/cancellation/uncertain-outcome behavior.
- Individual and team ownership are part of workspace identity. Team membership and shared state require separate decisions.
- Agent and extension contracts can remain environment-neutral while adapters retain distinct threat models and capabilities.

## Alternatives considered

- **Separate agent implementations for each environment:** rejected because behavior and policy would diverge.
- **Treat remote work as a transparent local filesystem mount:** rejected as a general architecture because it obscures identity, capabilities, transport failures, and remote execution boundaries.
- **Select a remote infrastructure provider now:** deferred; the product direction does not require selecting one before requirements and security review.

## Open decisions

Remote identity/authentication, transport/protocol, supported environment capabilities, Remote Connection Manager placement/lifecycle, trusted environment semantics, and how remote service deployment is operated.

## Revisit when

Remote requirements, threat modeling, or implementation constraints show that the common contract cannot preserve consistent agent semantics and environment-specific security.
