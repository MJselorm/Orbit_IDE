# Communication Protocols

## IDE to service

The extension host is the intended client of the Python AI service. Use versioned HTTP APIs for bounded request/response operations and WebSockets only for correlated streaming or live run events. A webview communicates with its extension host using a narrow message schema; it does not directly receive service credentials.

The same logical contract applies whether the target execution environment is local or remote. Requests bind an authenticated principal to an individual- or team-owned workspace, project/agent policy context, and explicit environment ID. The transport destination is not itself proof of workspace identity or permission. Keep the environment/runtime API separate from model-provider protocols.

## Contract requirements

- Version API routes and event envelopes; document compatibility and deprecation policy.
- Validate all request and event payloads with schemas and reject unknown or oversized input where appropriate.
- Include request/run correlation IDs, timestamps where useful, and explicit terminal/error event types.
- Bind each run to a validated principal, workspace ownership scope, environment identity, and applicable policy version.
- Define timeouts, cancellation, backpressure, reconnect/resume behavior, ordering, and duplicate handling.
- Return stable typed errors without exposing secrets, local paths, or provider internals unnecessarily.
- Bound event, prompt, and tool output sizes.

## Local transport security

For local execution, bind the service to loopback unless a reviewed requirement requires otherwise. Authenticate the client/service channel; loopback is not trusted identity. Validate Origin/Host and protect WebSocket upgrades and HTTP routes from cross-site requests. Avoid wildcard CORS and static credentials embedded in extensions or webviews.

For remote execution, a future Remote Connection Manager owns secure connection establishment and lifecycle. Require authenticated peer identity, confidentiality and integrity, replay-resistant request correlation, explicit environment/workspace binding, policy enforcement at the remote execution boundary, and safe credential rotation/revocation. Handle lost connections and uncertain operation completion without automatic replay of side-effecting calls. No remote provider, protocol, hosting model, or identity vendor is selected.

Team workspace communication additionally identifies the acting member and team/workspace scope; authorization must be rechecked server-side. Do not treat membership cached in the IDE as authoritative.

## Streaming semantics

Define whether events are best-effort or resumable, how a client observes cancellation and terminal state, and how reconnects avoid duplicate side effects. Remote disconnects must report unknown/in-progress outcomes explicitly and support emergency cancellation through the control plane where available. HTTP streaming or WebSockets may be selected per use case; do not add both without a requirement.

## Provider transport

Provider adapters own vendor-specific protocols and normalize errors/stream events behind gateway contracts. Provider secrets and provider protocol details remain on the service side.
