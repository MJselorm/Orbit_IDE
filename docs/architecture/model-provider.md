# Model Provider Architecture

> **Secondary/deferred subsystem.** Model-provider work supports retained optional AI capabilities; it is not the current product priority. See the Programming Practical roadmap in [TODO.md](../../TODO.md).

## Boundary

The model gateway exposes provider-neutral request, response, streaming event, structured output, capability, and error contracts. Provider adapters translate these contracts for Gemini, OpenAI, Anthropic, and OpenAI-compatible APIs. The orchestration layer depends on the gateway, not vendor SDKs.

The gateway is independent of whether the project workspace is local or remote. Provider execution and workspace execution are separate boundaries: a remote workspace does not imply a remote model provider, and provider selection does not authorize workspace tools. Agent and project policy may restrict providers or model capabilities, but the provider adapter never grants tool permissions.

## Adapter responsibilities

- Declare supported models and capabilities rather than assuming feature parity.
- Normalize streaming, token usage, finish reasons, rate limits, timeouts, and provider errors.
- Validate provider configuration and fail explicitly when credentials or capabilities are missing.
- Keep secrets in approved runtime secret storage; never send them to extensions or log them.
- Enforce timeouts, bounded retries, response limits, and cancellation.
- Treat provider output as untrusted and validate structured output before use.

## Data and privacy

Provider selection and context transmission must be visible and policy-controlled. Send the minimum required prompt/context and document provider retention, training, residency, and contractual considerations before release. Do not silently fall back to another provider when that changes data handling. For team-owned workspaces, team data-handling rules and any contractual provider constraints must be considered alongside individual settings. Do not make a provider available merely because its SDK or API is compatible.

No commercial or proprietary provider gateway is assumed. The product's open-source candidate and any potential commercial provider capabilities must have explicit module, API, and license boundaries; those boundaries remain subject to legal and product review.

## Testing

Use deterministic adapter tests and contract tests with mocked transports. Real provider credentials and calls are optional integration checks and must never be required in ordinary CI.
