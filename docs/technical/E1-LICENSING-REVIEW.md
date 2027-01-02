# E1 Licensing Review Package

## Status and scope

**Status:** Prepared for qualified legal review; no legal clearance has been obtained.

**Proposed E1 scope:** Windows 11 x64 local development build of the genuine Code - OSS workbench, acquired as a pinned submodule at `apps/ide/upstream/code-oss/` only after review. No AI agents, remote execution, team collaboration, public installer, Microsoft proprietary assets, Marketplace integration, or third-party extensions are in E1.

No upstream source or dependency manifests have been acquired or audited. This document identifies review work and evidence to collect; it is not legal advice, a complete inventory, or a conclusion that a build or distribution is permitted.

## Code - OSS upstream license

The official [Microsoft VS Code repository README](https://github.com/microsoft/vscode) identifies the repository as Code - OSS and says the source is available under the standard MIT license. It distinguishes the Visual Studio Code distribution, which includes Microsoft-specific customizations and is released under a Microsoft product license. The applicable source and license must be checked at the exact proposed commit, not inferred from a moving `main` branch.

The standard MIT grant permits use, copying, modification, merging, publication, distribution, sublicensing, and sale, subject to including the applicable copyright and permission notices in copies or substantial portions. It is provided without warranty and limits liability as stated in the license text. Treat this as a summary of the standard MIT form, not a finding that every file or artifact in Code - OSS is covered: verify the exact upstream `LICENSE.txt`, copyright notices, and separately licensed content at the proposed revision.

### Review points for counsel

- Verify the exact upstream commit's `LICENSE.txt`, copyright holders, license text, file headers, and any separately licensed subtrees or bundled materials.
- Confirm what source and binary components an E1 development build contains and which copyright/permission notices must accompany copies or substantial portions.
- Ensure required upstream notices are preserved in any permitted copy, derivative, test artifact, or later installer; do not remove or obscure upstream or third-party attribution.
- Review how product modifications and separately authored components can be licensed while maintaining applicable upstream notices and satisfying any additional component terms.
- Determine the required form and location of notices for local developer builds, controlled internal testing, downloadable installers, and commercial distribution separately.
- Confirm whether the proposed submodule acquisition and local development use are permitted under applicable terms and organizational policy before downloading source.

The MIT source license should not be conflated with Microsoft's Visual Studio Code product license. Microsoft's [Visual Studio Code product license](https://code.visualstudio.com/License/) states that it applies to the Visual Studio Code product and separately points to the Code - OSS MIT source. It is not the license for our product and must not be used as evidence of rights to Microsoft's product branding, proprietary customizations, Marketplace, services, or assets.

## Third-party dependency review process

**Audit status: not started; completeness is not claimed.** Without the approved source commit, lockfiles, build outputs, and exact package composition, there is no complete dependency inventory.

After acquisition is authorized, create an evidence-backed inventory for the exact pinned revision and E1 build:

1. Capture the source commit, submodule gitlink, repository license files, package manifests, lockfiles, build scripts, and upstream notices with immutable references.
2. Resolve and inventory direct and transitive dependencies separately for runtime, native/runtime frameworks, build, test, packaging, and any bundled extension or asset. Include Electron/Chromium, Node modules, native modules, grammars, fonts, icons, binaries, and downloaded build artifacts where applicable.
3. Determine which components are present in the local development build and which would ship in each prospective distribution artifact. Do not treat a build-time dependency as irrelevant without checking whether it is copied into the product or creates other obligations.
4. Record component name, version, source, license expression/file, copyright holder, notices, modification status, distribution status, and evidence. Generate an SBOM for each candidate artifact when packaging exists.
5. Use automated license/SBOM scanning as a triage aid, then manually verify detected license texts, exceptions, dual licensing, custom terms, missing metadata, and the contents of included binaries/assets.
6. Ask qualified counsel to assess compatibility of the exact component set with the chosen licenses for first-party open-source and potential commercial components.
7. Escalate GPL/AGPL or other copyleft terms, source-offer requirements, network-use triggers, attribution requirements, non-commercial terms, source-available restrictions, Commons-Clause/Business-Source-style restrictions, and other custom or unclear terms for specific review. This is a risk checklist, not a claim that any such dependency is present.
8. Produce the required notice bundle and any corresponding-source or offer materials determined to be necessary for each distribution channel. Block a release when a component has unknown, incompatible, or unapproved terms.

Do not represent the inventory as complete until reviewers have compared the generated dependency graph and assembled artifacts against the exact upstream lockfiles, native/build inputs, and packaging outputs.

## Microsoft proprietary assets, services, and branding: E1 exclusions

Our product must have its own name, visual identity, and product assets. Do not copy, bundle, reproduce, or enable the following for E1 unless a separate written authorization and legal/technical review permits a specific item:

- Visual Studio Code product name/logo, product icons, proprietary artwork, Microsoft-owned UI assets, or other Microsoft trademarks as our product identity. Refer to Code - OSS by its source/project name when needed; obtain separate review for nominative references.
- Microsoft-specific Visual Studio Code product customizations or proprietary binaries/assets that are not established as part of the reviewed Code - OSS source and license scope.
- Microsoft-published proprietary extensions or extension packs, including Copilot or other Microsoft account/service-integrated extensions. Review each exact package's source, license, service terms, and distribution rights before any future use.
- Microsoft account, Settings Sync, telemetry, update, licensing, or other service integrations and endpoints where these are product-specific, proprietary, or separately restricted. Inspect the selected revision and build configuration; do not assume a service is included or authorized.
- Visual Studio Marketplace gallery/configuration, Marketplace APIs, and Marketplace-sourced extensions. The upstream [contributor guide](https://github.com/microsoft/vscode/wiki/How-to-Contribute#extensions) says the Visual Studio Marketplace is not available from open-source builds.
- Any asset, functionality, endpoint, or package whose ownership, license, publisher terms, or redistribution authorization is unknown.

The Code - OSS development build may contain upstream functionality and assets that require individual review; do not infer that every file in an upstream repository is MIT-licensed merely from the repository-level license. E1 should use only the upstream source/build contents approved for that use and otherwise preserve an exclusion list.

## Extension marketplace and VSIX review

Upstream's open-source build guide says the Visual Studio Marketplace is not available from open-source builds. Therefore, the E1 baseline must work without the Marketplace and must not point the extension gallery at Marketplace endpoints. No third-party extensions are required for the specified baseline editor functions.

| Option | Publisher/terms | Compatibility | Updates and security | E1 position |
| --- | --- | --- | --- | --- |
| **Open VSX** | The Eclipse-managed [Open VSX publishing guide](https://github.com/eclipse/openvsx/wiki/Publishing-Extensions) describes a Publisher Agreement and namespace publishing permissions. The registry does not grant rights to the extension itself; review the publisher's license and any dependencies. | VS Code-compatible packaging is not a guarantee that every extension works in every Code - OSS revision. Check `engines.vscode`, APIs, platform/native dependencies, extension packs, and product/marketplace assumptions on the exact build. | Evaluate namespace ownership/verification, publisher identity, provenance, update policy, vulnerability response, scanning, and whether gallery configuration is supported. Open VSX documents extension-scanning checks, but scanning is not a security guarantee. | **Not enabled in E1.** Evaluate for a future release after legal and compatibility review. |
| **Manually installed VSIX** | Review the exact VSIX, publisher authorization, extension and bundled dependency licenses, notices, and terms. A VSIX file is a delivery format, not a license grant or safety endorsement. | Usually requires the supported VSIX install flow and compatibility with the pinned Extension API/runtime. Validate on the target Code - OSS revision. | The official [Marketplace documentation](https://code.visualstudio.com/docs/configure/extensions/extension-marketplace) says VSIX-installed extensions have auto-update disabled by default. Updates, revocation, provenance, integrity, and rollback therefore need an explicit operational process. Extensions run with IDE-level permissions; review publisher trust and code behavior. | **No extensions in E1.** Suitable only for individually reviewed test packages if a later task requires them. |
| **Our own future distribution mechanism** | We would control submission rules and publisher identity but must define terms, license verification, IP/takedown handling, privacy, and customer responsibilities. | We would own compatibility metadata and validation across the supported Code - OSS revisions and extension hosts. | We would own storage, signing/integrity design, update and rollback service, vulnerability intake, publisher verification, abuse handling, and security operations. | **Not an E1 deliverable.** Requires a separate product/security/legal decision. |
| **Visual Studio Marketplace** | Subject to Microsoft Marketplace terms and eligibility; separately licensed extensions retain their own terms. | Upstream documents that Marketplace is not available from open-source builds. Do not patch this restriction or reuse credentials/endpoints without written review. | Publisher identity, extension permissions, and Microsoft service terms require review. | **Excluded from E1.** |

No extension is automatically acceptable because it appears in a registry, is open source, or has a familiar publisher. Evaluate publisher authorization, license, source provenance, release process, dependency chain, native code, permissions, telemetry/network behavior, compatibility, updates, and vulnerability response.

## Questions for qualified legal review

- Does the proposed use of the exact Code - OSS revision and submodule satisfy MIT notice and any other applicable terms for local development and controlled testing?
- Which upstream files, bundled extensions, fonts, icons, binaries, and generated artifacts have separate licenses or Microsoft product/service restrictions?
- What notices and source availability obligations apply to modified source, local builds, internal test artifacts, installers, and any commercial offering?
- Which direct/transitive/runtime/build dependencies require special treatment, and are any terms incompatible with proposed first-party open-source or potential commercial components?
- Which Microsoft names may be used for factual identification, and which marks, product names, images, icons, and proprietary integrations must remain excluded?
- Can any Microsoft extension/service be used in a Code - OSS-based product, and under what publisher, service, and redistribution terms? E1 defaults to exclusion.
- What are the current Marketplace and Open VSX publisher, consumer, extension redistribution, API, update, and eligibility terms for this product and its target geographies?
- How should our own open-source components be licensed, and how should potential proprietary components be separated without implying a final open-core license?
- What Windows code-signing, user notices, privacy, export, update, and source/notice obligations apply to each distribution tier?

## Official sources for review

- [Code - OSS upstream README](https://github.com/microsoft/vscode)
- [Code - OSS upstream `LICENSE.txt`](https://github.com/microsoft/vscode/blob/main/LICENSE.txt)
- [Visual Studio Code product license](https://code.visualstudio.com/License/)
- [Microsoft trademark guidance](https://www.microsoft.com/en-us/legal/intellectualproperty/trademarks)
- [Visual Studio Marketplace Terms of Use](https://aka.ms/vsmarketplace-ToU)
- [Visual Studio Code extension marketplace documentation](https://code.visualstudio.com/docs/configure/extensions/extension-marketplace)
- [Open VSX extension publishing guide](https://github.com/eclipse/openvsx/wiki/Publishing-Extensions)
- [Open VSX namespace access and verification](https://github.com/eclipse/openvsx/wiki/Namespace-Access)

The upstream links are mutable. Review the exact proposed commit and current terms at the time of review, and retain immutable evidence. This package is not legal advice or legal approval.

## Acquisition readiness checklist

### Technically documented

- [x] Official Code - OSS source repository identified.
- [x] Proposed pinned submodule path recorded; the submodule has not been initialized.
- [x] Windows 11 x64 initial target confirmed by product direction.
- [x] Upstream build workflow and version-source rule documented; exact versions must be rechecked at the selected commit.
- [x] Baseline E1 capability ownership and manual smoke-test matrix documented.
- [ ] Exact upstream commit and package composition selected/inspected.
- [ ] Windows build prerequisites installed and verified. This is intentionally not performed in this review.

### Requires qualified legal review

- [ ] Review exact upstream MIT text, copyright/attribution, modification, local-copy, and redistribution obligations.
- [ ] Review exact source contents, bundled extensions/assets, third-party notices, and full dependency/license inventory.
- [ ] Approve treatment/exclusion of Microsoft proprietary branding, services, extensions, Marketplace, and restricted assets.
- [ ] Review Open VSX, VSIX, and any future distribution terms and publisher/extension licensing.
- [ ] Select first-party open-source licensing and boundaries for any proprietary commercial components.
- [ ] Approve notice/attribution, source availability, signing, privacy, and distribution-tier obligations.

### Distribution decisions still required

- [ ] Confirm E1 is local developer-only and decide the conditions for any internal testing.
- [ ] Decide whether public installers will be offered and under which license/notice/support/update model.
- [ ] Define open-core component boundaries and approve any commercial/team/enterprise distribution.
- [ ] Choose an extension source for any post-E1 extensions, with compatibility, update, security, and publisher controls.
- [ ] Define Windows artifact signing, update channel, rollback, vulnerability response, and release provenance before distribution.

**Readiness result:** The review package is ready to submit to qualified counsel. **Code - OSS source acquisition, submodule initialization, dependency installation, and build authorization remain pending** until required legal findings are recorded, outstanding E1 distribution choices are approved, and the user explicitly authorizes implementation.
