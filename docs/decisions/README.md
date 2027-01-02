# Architecture Decision Records

Record significant choices, alternatives, consequences, status, and revisit triggers as numbered decision records. Supersede decisions with a new record instead of silently rewriting history.

- [0001: Code - OSS integration](./0001-code-oss-integration.md) — proposed pinned upstream submodule, gated on legal review.
- [0002: Python service foundation](./0002-python-service-foundation.md) — proposed local service and initial local SQLite use.
- [0003: Unified execution environments](./0003-unified-execution-environments.md) — common local/remote environment interface; provider and protocol not selected.
- [0004: Agent permission scopes and workspace ownership](./0004-agent-permission-scopes-and-workspace-ownership.md) — centralized policy engine and individual/team ownership; precedence remains open.
- [0005: Open-core boundaries](./0005-open-core-boundaries.md) — product direction confirmed; licensing and commercial boundaries pending.
- [0006: E1 licensing and distribution gates](./0006-e1-licensing-and-distribution-gates.md) — proposed Windows 11 x64 local-build scope; acquisition and distribution remain gated on qualified review.
- [0008: Neon Managed Auth for Electron](./0008-neon-managed-auth-for-electron.md) — keep the managed SDK for email auth; defer social OAuth that requires unsupported custom server configuration.
