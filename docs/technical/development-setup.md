# Development Setup

## Current state

This repository is a documentation and configuration foundation. No application code, Code - OSS checkout, dependency lockfiles, or virtual environments have been created. Do not run these setup commands until the relevant milestone/component is authorized.

## Prerequisites

- Git.
- Node.js and any platform tooling required by the selected Code - OSS revision.
- Python 3.12 or newer and `uv` for the AI service.
- Platform-specific build tools described by the upstream Code - OSS documentation.

Exact versions for the IDE must be read from its selected upstream revision. Do not assume a repository-wide Node.js version or package manager.

## AI service environment (when M4 is authorized)

From `apps/ai-service/`, create/synchronize the service environment with `uv sync`. Copy `.env.example` to a local `.env` only if a component needs configuration; keep the local file untracked and supply credentials through an approved secret mechanism. A lockfile should be generated and committed when the service dependency set is approved.

No server start command is documented yet because there is no application entry point.

## Code - OSS environment (E1 planning only)

The [E1 Windows Code - OSS build plan](./code-oss-windows-build.md) records the current upstream prerequisites and conditional acquisition/build sequence. It is planning guidance only: legal review and separate implementation authorization are required before downloading source, initializing the submodule, installing dependencies, or running builds. Once authorized, use exactly the Node.js version, package manager, lockfiles, and scripts required by the pinned revision, from inside the upstream submodule only. Do not run a package manager from repository root against upstream.

## Checks

No CI pipeline or product test commands are currently configured. Add lint, type, unit, integration, and packaging checks with their first corresponding implementation and document platform coverage.
