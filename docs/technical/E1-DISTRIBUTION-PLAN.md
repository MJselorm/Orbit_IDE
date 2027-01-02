# E1 Distribution Plan

## Status and scope

**Status:** Proposed for review; no legal or distribution approval has been obtained.

E1 is limited to a Windows 11 x64 local development build of the official Code - OSS workbench. It is not an installer or public product release. No AI agents, remote execution, team collaboration, Microsoft proprietary assets, Marketplace integration, or third-party extensions are planned for E1.

Distribution terms below identify review gates and operational risks, not legal conclusions. The Code - OSS source, each dependency, our own components, and the assembled artifact can have distinct terms. The root [LICENSE notice](../../LICENSE) remains pending.

## Proposed component boundaries

| Component class | E1/product treatment | License/approval state |
| --- | --- | --- |
| **Upstream Code - OSS** | Isolated pinned submodule under `apps/ide/upstream/code-oss/`; follow upstream build and preserve provenance/notices. No source acquired yet. | Upstream README identifies source as MIT; review exact revision and included content with qualified counsel before acquisition/use. |
| **First-party open-source product components** | Product-owned extensions, configuration, and shared components kept outside upstream source. No first-party editor customization is needed for E1's baseline capabilities. | No final license selected. |
| **Potential proprietary commercial components** | Not defined or included in E1. If later approved, isolate behind explicit component/package/API boundaries and avoid hidden dependencies from open-source components. | No feature list, license, or legal approval. |
| **Third-party dependencies and assets** | Inventory every dependency and artifact actually used or shipped; preserve applicable notices. Do not bundle Marketplace extensions or unreviewed assets. | No complete dependency audit; manifests and artifacts must be inspected after approved acquisition. |

“Open-core” is a product direction, not a license grant, an assurance of commercial redistributability, or a decision about which capabilities will be proprietary. No MIT conclusion about Code - OSS transfers to our own product.

## Distribution tiers and controls

| Tier | Proposed E1 position | Required review and controls before use |
| --- | --- | --- |
| **Local development build** | First E1 target: run `.\scripts\code.bat` from the pinned upstream checkout on the developer's Windows 11 x64 machine. Keep local to the development environment; do not publish artifacts. | Counsel to confirm source acquisition/local use and notice requirements for the exact source. Keep provenance and excluded-asset list. Do not enable restricted services or use unreviewed extensions. |
| **Controlled internal testing** | Not in E1 by default. May be proposed after the local development build passes acceptance tests. | Obtain approval for test distribution scope; prepare an artifact-specific dependency/license and notice inventory; control access and signing keys; document telemetry/privacy, update, vulnerability intake, and tester terms. |
| **Public downloadable installer** | Out of scope. | Separate legal approval for all bundled source, runtime, native modules, assets, fonts, built-in extensions, and notices; decide product license, branding, source/notice availability, Windows code signing, installer, privacy, update and rollback mechanisms, security response, and support. |
| **Commercial distribution** | Out of scope; no commercial feature boundary or license is selected. | Qualified counsel must review open-core component separation, all upstream/dependency terms, notices and source obligations, branding, customer terms, support, update rights, marketplace use, and rights to each commercialized feature/artifact. |

No tier is authorized merely because Code - OSS source is public or MIT-licensed. Each release artifact and its update channel needs its own review.

## Windows update and bundled dependency risks

- Do not inherit Visual Studio Code's update endpoints, service integrations, telemetry settings, product identity, or proprietary services by assumption. Inspect the pinned source/build configuration and explicitly decide what is enabled.
- A custom E1 development build does not inherit Microsoft's Visual Studio Code product update rights or support. No automatic update mechanism should be added for E1.
- For any later installer, define signed update metadata/artifacts, key custody/rotation, integrity verification, staged rollout, rollback, failure recovery, and supported Windows versions before shipping.
- Regenerate the dependency/SBOM and notice set from exact pinned source and lockfiles for every release. Review production/runtime and build-time dependencies and verify what is present in the assembled installer.
- Track Electron/Chromium and native module versions, security advisories, patch provenance, and rebuild obligations. A source lockfile alone does not establish a safe or redistributable artifact.
- Include only assets and extensions with verified origin, license, compatibility, publisher authority, and distribution rights. Keep proprietary Microsoft branding, Marketplace extensions, and restricted services excluded unless separately approved.
- Maintain source-to-artifact provenance, checksums, build environment/toolchain records, license notices, and release approval evidence.

## Extension distribution recommendation

For E1, rely only on upstream included functionality and install no third-party extensions. Marketplace access is not required for the requested editor capabilities.

For later extension needs, evaluate in this order:

1. **Open VSX:** preferred candidate for a Code - OSS-oriented gallery, not pre-approved. Review Eclipse Publisher Agreement, namespace ownership/verification, publisher provenance, extension licensing, compatibility, scanning limits, updates, and registry availability. The registry's own license is not an extension license.
2. **Manual VSIX:** use only for specifically reviewed packages and controlled testing. Verify the publisher, package hash/provenance, license/notices, dependencies, permissions, and compatibility. The official VS Code docs state auto-update is disabled by default for VSIX-installed extensions, so updates and revocation need an explicit process.
3. **Own future distribution:** consider only if product requirements justify maintaining a registry or feed. We would own publisher onboarding, license review, package integrity, update/rollback, privacy, abuse handling, and vulnerability response.

Do not connect to Visual Studio Marketplace from an open-source build. Upstream's contributor guide states it is unavailable in open-source builds; separate [Microsoft Marketplace Terms of Use](https://aka.ms/vsmarketplace-ToU) and eligibility review would be required for any future proposal.

## Decisions requiring approval

- Qualified legal review of the exact Code - OSS revision and Windows artifact content.
- E1 local-only versus any controlled internal tester distribution.
- Product-owned open-source license(s), contribution terms, and notice location.
- Whether any commercial component is planned and how it is isolated.
- Extension gallery policy and whether Open VSX is acceptable for a future product.
- Microsoft branding/product name and asset exclusion/approval policy.
- Telemetry, update, privacy, signed distribution, support, and vulnerability-response policy for public/commercial releases.

See the [E1 licensing review package](./E1-LICENSING-REVIEW.md) for a detailed checklist and the sources to provide to counsel.
