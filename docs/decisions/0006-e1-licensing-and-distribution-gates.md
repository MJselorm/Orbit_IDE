# ADR 0006: Gate E1 Acquisition and Distribution on Licensing Review

- **Status:** Proposed; no legal review or clearance obtained.
- **Date:** 2026-12-06

## Context

E1 is the first Windows 11 x64 desktop editor, using the official Microsoft Code - OSS repository and a proposed pinned Git submodule. The product direction is open-core. The repository has no Code - OSS checkout, no complete third-party dependency inventory, and no selected license for first-party components. The project needs a reviewable separation among upstream source, product-owned open-source components, third-party dependencies, and any future proprietary components.

## Decision

1. Prepare and submit the licensing and distribution review packages before acquiring upstream source.
2. After qualified review and explicit authorization, use a pinned `microsoft/vscode` submodule at `apps/ide/upstream/code-oss/`; keep all upstream source isolated and retain applicable notices and provenance.
3. Treat E1 as a local Windows 11 x64 development build only. Do not distribute installers or enable Microsoft proprietary product branding/assets, Microsoft-published proprietary extensions, restricted services, or Visual Studio Marketplace integration in E1.
4. Do not bundle third-party extensions in E1. For future needs, evaluate Open VSX, individual VSIX packages, or a first-party distribution mechanism on publisher terms, extension licensing, compatibility, update behavior, provenance, and security.
5. Keep the product's own licenses, first-party open-source boundaries, and potential commercial/team components undecided until reviewed. Open-core is a direction, not a license decision.
6. Do not declare dependency/license review complete until the exact pinned source, manifests, lockfiles, native/build inputs, included assets/extensions, and assembled artifact have been inspected.
7. Review local, internal, public, and commercial distribution tiers separately, including notices, attribution, bundled dependencies, updates, signing, privacy, and any applicable source availability obligations.

## Consequences

- Source acquisition, submodule initialization, dependency installation, and build remain blocked pending qualified review and explicit user authorization.
- The E1 development build is not a redistributable installer and does not inherit Microsoft's Visual Studio Code product license, brand, Marketplace access, update service, or proprietary integrations.
- A dependency inventory and final notice bundle cannot be completed before source acquisition and artifact composition; acquisition itself remains subject to review of the proposed use.
- Marketplace alternatives and product-owned component licenses remain open decisions.
- Each future distribution tier requires its own package and legal review.

## Alternatives considered

- **Assume Code - OSS MIT covers the entire product/build:** rejected; third-party dependencies, bundled assets, proprietary services, trademarks, and first-party code have separate review needs.
- **Enable Visual Studio Marketplace by default:** rejected; upstream says it is unavailable in open-source builds, and separate terms/eligibility apply.
- **Use any Open VSX extension by default:** rejected; publisher authorization, extension licensing, compatibility, update behavior, and security require individual review.
- **Distribute an installer during E1:** rejected; current E1 objective is a local development editor only.

## Open questions for qualified review

- What is required to acquire and locally build the exact Code - OSS revision under its MIT and other applicable terms?
- Which artifacts, dependencies, notices, and source availability conditions apply to local, internal, public, or commercial Windows builds?
- Which Microsoft trademarks, assets, extensions, services, and integrations must remain excluded, and what factual Code - OSS references are acceptable?
- What license and contribution terms should apply to first-party open-source components, and what boundaries are needed for any proprietary capabilities?
- Which extension registry or manual distribution mechanism is legally and operationally appropriate?
- What signing, update, privacy, support, and vulnerability-response requirements apply to Windows distribution?

## Revisit when

Qualified counsel provides written findings, the exact upstream revision and dependency/artifact inventory are available, or E1 scope changes beyond a local development build.
