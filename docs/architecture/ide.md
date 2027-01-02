# IDE Architecture

> **Proposed integration architecture.** The current implementation is the Electron/React/Monaco application in `apps/ide/extensions/development-tools`, not a Code - OSS workbench. The active product work is the Programming Practical Examination Environment; retain this document for future integration decisions and do not interpret it as current runtime behavior.

## Ownership boundary

The selected Code - OSS revision supplies the desktop shell (Electron), workbench, Monaco editor, extension host, terminal infrastructure, and VS Code APIs. These remain upstream-owned. Product-owned code is isolated in `apps/ide/product/` and `apps/ide/extensions/`.

The open-core boundary is explicit: upstream Code - OSS is a separately licensed third-party foundation; our IDE extensions and customizations are product-owned components with licenses still to be selected; potential commercial capabilities are not yet defined or licensed. Keep these components separable in source, build, and packaging. Do not copy upstream assets or infer marketplace or redistribution rights from the Code - OSS license.

## Integration approach

- Prefer extensions, commands, views, webviews, themes, and documented product configuration.
- Keep React inside webviews where custom UI is required; use VS Code APIs for workbench integration.
- Use supported APIs for terminals, tasks, testing, debugging, and source control.
- Do not patch upstream source unless a reviewed requirement cannot be met through public extension points. Record every patch, rationale, test, and upstream rebase/removal plan.
- Keep upstream revision and build instructions authoritative for Node.js, package manager, dependencies, and commands.
- Present local and remote workspace/environment identity and connection state through product-owned extension UI, without embedding a remote provider or host-specific policy in the upstream IDE.
- Send a stable principal, workspace ownership scope (individual/team), target environment identity, and correlation ID through versioned service contracts.
- Delegate authorization to the service Agent Permission Engine. UI approval controls can collect user intent but are never the enforcement boundary.

## Webview constraints

Webviews are untrusted rendering contexts. Apply restrictive CSP, nonce-based script loading where applicable, minimal local resource roots, strict message schemas, and accessibility/theming support. Never embed API keys or trust a message merely because it originates from the extension's webview.

## Lifecycle

Extensions activate using declared events, dispose resources on deactivation, and communicate with the AI service through versioned contracts. UI failure must not compromise workspace data or silently trigger tools.

## Local and remote environments

The IDE may work with a local workspace or a future remote workspace, but product extensions use the same environment and workspace concepts. Local work uses supported VS Code workspace APIs and the local execution adapter. Remote connections are owned by the future Remote Connection Manager and environment adapters; the extension reports connection identity/state and does not implement a provider-specific tunnel or treat a remote host as trusted automatically. No remote infrastructure provider is selected.

## Individual and team ownership

Workspace views must communicate whether a workspace is individual- or team-owned and avoid presenting per-user agent settings as overrides of team policy. Membership, roles, synchronization, identity provider, and shared workspace configuration are not yet selected. Upstream source-control, terminal, and workspace features remain intact.

## Security

Webview UX must not imply that a requested action has been authorized. Service-side policy determines whether the action is allowed, requires approval, or is denied. Extension/service communication must be authenticated for local and remote use, and workspace content is transmitted only when selected for the task.
