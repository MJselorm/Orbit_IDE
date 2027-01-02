# Security Architecture

## Security posture

The system combines an IDE extension host, webviews, a local or future remote AI service/runtime, remote model providers, individual- and team-owned workspaces, persistence, and potentially powerful tools. Assume workspace files, model responses, extension messages, remote peers, and tool outputs can be malicious. Security is enforced at service and execution boundaries, not by prompt wording, autonomy settings, or UI alone.

## Trust boundaries

1. **Code - OSS upstream:** separately sourced and version-pinned; review licensing, notices, provenance, dependencies, and update diffs.
2. **Extensions/webviews:** UI/API clients with minimal privileges. Validate messages, restrict CSP/resources, and keep secrets out of renderer code.
3. **Local AI service:** authenticated, validated API boundary; loopback binding alone is insufficient protection. Validate Origin/Host and prevent cross-site request abuse.
4. **Model providers:** external processors. Minimize and disclose transmitted context; protect credentials and handle output as untrusted.
5. **Remote Connection Manager and remote runtime:** future authenticated peer and execution boundary. Verify peer/environment/workspace identity, protect transport, re-enforce authorization remotely, and handle disconnection and uncertain outcomes safely.
6. **Agent Permission Engine:** centralized authorization boundary across global, project/workspace, team, and agent scopes. Resolve policy and approval at execution time; fail closed on missing or conflicting policy.
7. **Local/remote tools:** privileged boundary. Deny by default, use least privilege, scoped approvals, isolation, limits, emergency cancellation, and auditable results.
8. **Individual/team workspace and persistence:** user/team-controlled data; authorize members, isolate ownership scopes, enforce path boundaries, file permissions, minimization, retention, and deletion.
9. **Open-core/build/release supply chain:** upstream, product-owned open-source, and any future commercial components have distinct provenance and license review. Pin and review dependencies/tools; protect signing keys; preserve notices and respect trademark/asset restrictions.

## Security requirements

- Authenticate the extension/service channel using an appropriate local mechanism; use per-session secrets or an OS-backed mechanism rather than a predictable static token.
- Bind to loopback by default; validate request origin, host, schema, size, and rate. Avoid unauthenticated permissive CORS.
- For remote operation, require authenticated peer identity, confidentiality and integrity, workspace/environment binding, credential rotation/revocation, and server-side authorization. Do not select or trust a remote provider by default.
- Keep API keys out of source, webviews, logs, telemetry, and persistent records. Never commit secrets.
- Treat prompts and tool results as data, not policy. Require structured validation and Agent Permission Engine authorization for every tool call, regardless of autonomous mode.
- Enforce policy for file reads; create/modify; deletion; terminal commands; dependency installation; network; browser automation; Git; deployment; environment variables/secrets.
- Resolve global, project/workspace, team, and agent policy centrally. Specify precedence and approvals explicitly; agent preferences cannot weaken team requirements or escape trusted workspace/environment limits.
- Apply CSP, minimal webview resource roots, and strict extension-to-webview message validation.
- Scope local and remote filesystem operations to canonical trusted workspace roots; handle symlink and time-of-check/time-of-use risks at the execution boundary.
- Require explicit policy, approval configuration, and isolation design for shell, dependency installation, browser, network, Git mutation, deployment, and secret access.
- Provide emergency cancellation across IDE, orchestration, and environment adapters; document that completed external side effects may not be reversible.
- Isolate team-owned state and authorize membership on the service/runtime side; cached IDE identity is not authoritative.
- Define safe logging, redaction, retention, deletion, and diagnostic export behavior.
- Review dependency provenance, upstream changes, Code - OSS MIT notices, third-party license obligations, Marketplace/Open VSX terms, Microsoft marks/assets, and component distribution licenses. No legal approval is implied.

## Threat scenarios to test

Prompt injection in repository files; malicious model-generated tool calls; local service CSRF or port discovery; remote peer impersonation or workspace confusion; insecure remote transport; team membership/policy bypass; webview message spoofing; symlink/path escape; shell/dependency-installation abuse; network/browser/Git/deployment/secret misuse; provider key leakage; emergency cancellation failure; oversized outputs/resource exhaustion; malicious dependency/upstream changes; and accidental transmission or retention of sensitive individual/team workspace content.

## Security review gates

Threat model local/remote execution and tool classes before enabling tools; perform security review before autonomous workflows, team sharing, and browser automation; complete qualified license and distribution review before upstream acquisition/distribution; document mitigations and accepted residual risks before release.
