# ADR 0002: Use a Local Python Service with SQLite as the Initial Backend

- **Status:** Proposed.
- **Date:** 2026-12-06

## Context

The finalized stack specifies Python 3.12+, FastAPI, Pydantic, asyncio, HTTPX, SQLAlchemy 2, Alembic, and SQLite for AI functionality. The IDE and AI service need separate responsibilities and testable contracts.

## Decision

Plan for a separately operated Python service supporting local development and future authenticated remote execution. Use FastAPI/Pydantic for validated API boundaries, SQLAlchemy 2/Alembic for persistence, and SQLite only as an initial local-development persistence option. SQLite is not a team-shared or remote coordination store. Use uv for service dependency management, independent of upstream IDE tooling.

## Consequences

- The service/extension transport requires versioned contracts and explicit local authentication.
- Shared team persistence and remote service state require a separate architecture decision; SQLite is not assumed to support either.
- Dependency versions and lockfiles will be committed when implementation is authorized and resolved through uv.
- Remote deployment, authentication details, persisted data model, team identity, and retention remain implementation decisions requiring review.

## Revisit when

Requirements call for team-shared persistence, remote state, a different persistence scale, or a different deployment model.
