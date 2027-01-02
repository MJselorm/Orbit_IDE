# ADR 0001: Keep Code - OSS as a Pinned Upstream Dependency

- **Status:** Proposed; acquisition is blocked on licensing/distribution review and revision selection.
- **Date:** 2026-12-06

## Context

The product uses Code - OSS as its IDE foundation. Its source, build system, package manager, and dependency versions are maintained upstream. Product code must remain distinguishable, and upstream source must not be copied or unnecessarily restructured.

## Decision

Use a pinned Git submodule at `apps/ide/upstream/code-oss/` as the default acquisition model, after completing the licensing/distribution review and selecting a revision. Keep extensions and product-owned code outside the submodule. Treat any upstream patch as an exceptional, separately documented change with an upstreaming or removal plan. Follow the pinned revision's build instructions and package manager exactly.

## Alternatives considered

- **Independent fork:** useful if sustained upstream source changes are demonstrably necessary, but creates long-term merge and maintenance obligations. Reconsider only with evidence that supported extension points are insufficient.
- **Vendored source:** duplicates upstream source, obscures provenance, and makes updates/compliance harder; rejected.
- **Direct download or unpinned clone:** weakens reproducibility and provenance; rejected as the source-management strategy.

## Consequences

- A clone requires explicit submodule initialization and revision updates.
- CI and contributors must verify the pinned commit and preserve upstream notices.
- Distribution obligations are not resolved by this architecture decision; no source acquisition or redistribution should occur before review.
- The repository root must not impose pnpm or any other package manager on upstream Code - OSS.

## Revisit when

Licensing review, chosen revision, build/CI design, or demonstrated upstream patch requirements change the trade-offs.
