# Contributing

## Project status and scope

This repository currently contains architecture and development-readiness documentation only. Do not add product behavior, an upstream Code - OSS checkout, or new dependencies without an approved milestone. See [TODO.md](./TODO.md).

## Development conventions

- Keep upstream Code - OSS source isolated and unmodified by default. Follow the selected revision's own contribution, package-manager, formatting, and build instructions.
- Keep IDE integration in supported VS Code extension APIs and custom webview UI; keep backend responsibilities in the Python service.
- Prefer small, reviewable changes and explicit contracts between components.
- Use TypeScript strictness and the repository's configured formatting/lint tools for product TypeScript; use Ruff and Pytest for Python when implementation begins.
- Validate inputs at boundaries, use typed errors, and fail closed on permissions. Never commit credentials or real user data.
- Update directly related documentation and architecture decision records when behavior or ownership changes.
- Avoid placeholders that look executable, unneeded abstractions, and empty application modules.

## Branch strategy

- Base work on the repository's agreed default branch.
- Use short-lived branches named `feature/<summary>`, `fix/<summary>`, `docs/<summary>`, or `chore/<summary>`.
- Keep each pull request focused; do not bundle unrelated formatting or generated files.
- Rebase or merge the current default branch according to repository policy; do not rewrite shared branch history.

## Code quality and security

- Run the narrowest relevant tests and checks, then broader checks when the change affects shared boundaries.
- Add focused tests for behavior introduced or corrected; document checks that cannot run locally.
- Review dependency changes, licenses, and lockfile impact. Do not alter Code - OSS dependency versions or package-manager files outside an approved upstream update.
- Treat model output, workspace files, provider responses, tool output, and webview messages as untrusted.
- Never log secrets. Use placeholders in examples and keep local environment files out of version control.

## Contribution workflow

1. Open or reference an issue describing the need, scope, and milestone.
2. Confirm architectural and licensing implications before changing subsystem boundaries or upstream source.
3. Make the smallest coherent change and update relevant documentation.
4. Run checks appropriate to the changed files and inspect the final diff.
5. Submit a pull request with rationale, change summary, validation evidence, risks, and follow-up items.
6. Request review from maintainers responsible for affected boundaries; resolve review feedback before merge.

Until CI is introduced, pull requests should state explicitly which checks were run and why any check was unavailable.
