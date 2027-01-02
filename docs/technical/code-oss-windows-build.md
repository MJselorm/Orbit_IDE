# E1: Windows Code - OSS Development Build Plan

## Status

Planning document only. No Code - OSS source has been downloaded, no submodule initialized, no dependencies installed, and no build or test run. Source acquisition remains blocked on the licensing review recorded in the root [LICENSE notice](../../LICENSE). E1 implementation also requires a separate explicit authorization after this plan and prerequisites are reviewed.

The inspection target was the official `microsoft/vscode` repository on 2026-12-06. Its moving `main` branch reported `.nvmrc` value `24.22.3` and `package.json` package manager `pnpm@12.16.0` at the inspected head (`3a1b4ed48dd0c8518f4cbee18e546b51979a71f4`). These are a point-in-time reference, not an approved revision or toolchain lock for E1. Re-read all version and build metadata from the exact approved commit before setup.

## E1 target

Use the genuine Code - OSS source, Electron desktop shell, VS Code workbench, extension host, Explorer, Monaco-backed editor, search, terminal, and upstream build scripts. The first deliverable is an upstream development build that launches locally on Windows and passes the editor smoke matrix. It is not a custom editor, a Monaco-only Electron app, a branded distribution, or an installer.

Windows 11 x64 is the confirmed initial E1 target. ARM64 and other Windows versions are outside the initial target unless separately approved; use matching Node.js, native toolchain, and upstream build components for any later architecture.

## Upstream acquisition and repository integration

The official source is [microsoft/vscode](https://github.com/microsoft/vscode), identified by its README as the Code - OSS repository. Its contributor guide documents cloning the source, installing dependencies, running the watch build, and launching the Windows development workbench.

After licensing clearance, revision selection, and explicit implementation authorization:

1. Select an exact upstream commit and review its license, notices, `.nvmrc`, `packageManager`, lockfile, prerequisite guide, and build scripts.
2. Add the official repository as a pinned Git submodule at `apps/ide/upstream/code-oss/`. Record the resulting gitlink commit in the parent repository; do not vendor/copy its source or use a floating branch as the product revision.
3. Keep all upstream installation, build, and launch commands in the submodule working directory. The repository root must not manage or rewrite upstream dependencies.
4. Keep product-owned extensions and configuration under `apps/ide/extensions/` or `apps/ide/product/`. Do not modify upstream files for baseline E1 behavior.
5. If a necessary upstream gap is demonstrated, first check supported settings and extension APIs. Only then propose a minimal patch, record its rationale/tests/provenance, and maintain a separate patch/rebase plan. A sustained patch burden may justify revisiting the submodule decision in favor of a fork; do not fork preemptively.

Example acquisition and pinning sequence for a later authorized task (not executed):

```powershell
git submodule add https://github.com/microsoft/vscode.git apps/ide/upstream/code-oss
git -C apps/ide/upstream/code-oss checkout <approved-upstream-commit>
```

The exact commit must be selected before dependency setup. The first command downloads source and must not be run until legal and implementation gates are satisfied.

## Windows prerequisites

Follow the official [How to Contribute prerequisites](https://github.com/microsoft/vscode/wiki/How-to-Contribute#prerequisites) and the approved checkout's files, not this snapshot, as the final source of truth.

- **OS/architecture:** Native Windows 11 x64 for E1, subject to the pinned revision's support. Windows ARM64 and other Windows versions are not part of this initial target. Windows Subsystem for Linux is not the native Windows build path.
- **Path:** Clone under a path without spaces; the current workspace path has no spaces. The upstream guide also warns that non-ASCII characters in the Windows profile path can cause `node-gyp` problems.
- **Git:** Required for source and submodule operations.
- **Node.js:** Install the architecture-compatible version specified by the pinned revision's `.nvmrc`. The current guide states Node.js 22 or newer and recommends a version manager such as `fnm`; the inspected moving `main` currently says `24.22.3`.
- **Package manager:** Use the exact version in the pinned revision's `package.json` `packageManager` field. The current guide calls for pnpm 11+ and the inspected moving `main` declares `pnpm@12.16.0`. This is an upstream requirement only; do not introduce pnpm at the development-environment repository root.
- **Python:** Required by `node-gyp`. Confirm a version supported by the pinned revision's native module toolchain and ensure `python` resolves in the build shell. The VS Code AI-service Python version is a separate concern.
- **C/C++ build tools:** Use the Visual Studio Installer and the supported Visual Studio Build Tools version stated by the current upstream guide. Install the Desktop development with C++ workload, Windows SDK, and architecture-appropriate Spectre-mitigated MSVC runtime, ATL, and MFC components required by native dependencies. The current guide lists Visual Studio 2026 / Windows 11 SDK 26100 components; re-check the pinned revision's instructions and `node-gyp` selected Visual Studio instance before installing.
- **Resources:** Reserve enough disk space for the source, `node_modules`, generated build output, and caches. If considering a development container instead, upstream currently documents at least 4 cores and 6 GB RAM (8 GB recommended); validate container support and desktop display needs separately.

Do not install prerequisites as part of this plan. Do not run upstream's optional `setup-feed` or `reauth-feed` unless the selected revision demonstrably requires its internal Azure feed and that side effect is separately approved; upstream documents that feed setup installs a global credential provider and changes the user's npm registry. Public npm registry users do not need that setup.

## Build and launch sequence

After all gates and prerequisites are approved:

1. Open a native Windows PowerShell or Developer shell suitable for the selected Visual Studio toolchain.
2. Change to `apps/ide/upstream/code-oss/`.
3. Select the pinned Node version from `.nvmrc` using the chosen Node version manager.
4. Provision the exact upstream-pinned package manager and run `pnpm install` from the upstream root. Review and retain the upstream lockfile unchanged.
5. Start `pnpm watch` from the upstream root and wait for its initial full compilation to finish. Keep the watcher running; it is the documented development workflow and also builds the runnable development host.
6. In a separate terminal, from the same upstream root, run `.\scripts\code.bat` to launch the Windows Electron development workbench. Use File > Open Folder to open a disposable test project outside the upstream checkout.
7. Record actual versions, commands, compilation result, logs/errors, and test evidence. Do not package or distribute this development build as a product.

These are the current upstream guide commands; confirm script names and behavior at the pinned revision before execution. Do not run dependency installation or build commands until E1 is approved.

## Capability ownership

| Requirement | E1 implementation source | Product changes expected |
| --- | --- | --- |
| Windows desktop launch | Upstream Electron shell, workbench, and development launcher | None for baseline |
| Open project folders and browse files | Upstream workbench and Explorer | None for baseline |
| Create/open/edit/rename/delete files | Upstream Explorer and editor | None for baseline |
| Save and unsaved-change state | Upstream editor/workbench | None for baseline |
| Multiple tabs | Upstream editor groups/tabs | None for baseline |
| Syntax highlighting/basic language support | Upstream editor and included built-in language features | Verify without Marketplace extensions; report any language gap separately |
| Search and find/replace | Upstream workbench search/editor | None for baseline |
| Integrated terminal and running programs | Upstream terminal infrastructure and Windows shell | None for baseline |

Custom branding, product navigation, AI interfaces, and project/agent features are out of scope. Use supported extensions and configuration for future product additions. Do not change upstream source merely to re-label or duplicate built-in workbench functions.

## Licensing and distribution gates

The upstream README says Code - OSS source is available under the standard MIT license and distinguishes the Visual Studio Code distribution—which includes Microsoft-specific customizations under a Microsoft product license. Before source acquisition or any redistribution, qualified review must cover:

- The exact upstream commit's MIT license, copyright/permission notices, and any bundled source/assets.
- All direct/transitive dependency licenses, notices, redistribution and attribution obligations for the exact build.
- Microsoft/Visual Studio Code names, trademarks, logos, icons, proprietary customizations/assets, and product naming restrictions. MIT source licensing is not trademark or proprietary-asset permission.
- Whether a local development build is allowed within the intended use and what notices must remain; public distribution is a separate review gate.
- Extension sources: the upstream contributor guide states the Visual Studio Marketplace is not available from open-source builds. Do not depend on it for E1. Evaluate [Open VSX](https://open-vsx.org/) and each extension's terms separately before any later use.
- Licensing for our own open-source components and any potential commercial or team/enterprise components; no product license or legal approval has been selected.

Reference sources:

- [Code - OSS upstream repository and README](https://github.com/microsoft/vscode)
- [Upstream How to Contribute: prerequisites](https://github.com/microsoft/vscode/wiki/How-to-Contribute#prerequisites)
- [Upstream How to Contribute: getting sources](https://github.com/microsoft/vscode/wiki/How-to-Contribute#getting-the-sources)
- [Upstream How to Contribute: build and run](https://github.com/microsoft/vscode/wiki/How-to-Contribute#build-and-run)
- [Upstream How to Contribute: build](https://github.com/microsoft/vscode/wiki/How-to-Contribute#build)
- [Upstream `.nvmrc`](https://github.com/microsoft/vscode/blob/main/.nvmrc)
- [Upstream `package.json`](https://github.com/microsoft/vscode/blob/main/package.json)
- [Upstream MIT license](https://github.com/microsoft/vscode/blob/main/LICENSE.txt)
- [Visual Studio Code product license](https://code.visualstudio.com/License/)
- [Microsoft trademarks](https://www.microsoft.com/en-us/legal/intellectualproperty/trademarks)
- [Extension Marketplace documentation](https://code.visualstudio.com/docs/editor/extension-marketplace)

The upstream `main` links are mutable. Review the same files at the exact proposed commit before acquisition, record the commit permalink, and preserve the applicable license and notices. This guide is not legal advice or legal approval.

## Acceptance-test procedure

Use a disposable workspace with representative text/code files and no secrets. Do not use the upstream source checkout as the test project.

1. Start the development build and confirm it is a separate Code - OSS Electron window.
2. Open the disposable existing project folder; expand/collapse directories and open files in Explorer.
3. Create a file, edit it, rename it, save it, reopen it, then delete it. Confirm the filesystem reflects each action and no unrelated files change.
4. Modify a saved file and confirm dirty/unsaved indication; save, close, reopen, and confirm the saved contents. Trigger a close with unsaved edits and confirm the expected prompt.
5. Open multiple files in tabs, switch between them, edit each, and confirm state does not cross between files.
6. Open representative built-in formats (for example TypeScript/JavaScript, JSON, and Markdown) and confirm syntax highlighting/basic language support is available without fetching Marketplace extensions.
7. Use editor find/replace and workspace search; confirm expected matches and replacement scope in the disposable project.
8. Open the integrated terminal, confirm the expected Windows shell starts in the workspace, run a harmless program from the disposable project, and confirm output/status are visible.
9. Close and relaunch the development window and verify saved files remain correct. Record any built-in functionality gaps without patching upstream during the smoke test.

The upstream test and smoke-test suites are additional evidence and must be run only after the build prerequisites are approved. Follow the pinned revision's test README/scripts; do not run broad or destructive cleanup commands in the shared repository.
