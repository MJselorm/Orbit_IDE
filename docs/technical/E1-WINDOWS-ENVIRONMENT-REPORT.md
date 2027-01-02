# E1 Windows Build Environment Readiness Report

## Assessment scope

- **Assessment date:** 2026-12-06
- **Target:** Windows 11 x64 native Code - OSS development build
- **Method:** Read-only inspection of OS metadata, installed tools, selected environment-variable presence, disk, memory, and processor details.
- **Not performed:** No source acquisition, submodule initialization, dependency installation, configuration changes, or builds.
- **Secret handling:** Environment-variable values were not recorded. Credential-sensitive values, if any, were not displayed.

The applicable upstream versions and components must be confirmed again against the exact approved Code - OSS commit. See the [Windows Code - OSS build plan](./code-oss-windows-build.md).

## Summary verdict

**NOT READY to run the Code - OSS build.** The machine has a suitable Windows 11 Pro x64 base, Git, and an AMD64 processor with four cores. However, the available C: space is very limited, no MSVC C++ build tools or Windows SDK were detected, pnpm is not currently available, and the installed Node.js/Python versions are not yet verified against the eventual pinned revision. Build readiness also remains subject to the separate licensing review and explicit implementation authorization.

## Requirement assessment

| Requirement | Status | Inspection result |
| --- | --- | --- |
| Windows version, edition, architecture | **READY** | Windows 11 Pro, 64-bit, version `10.0.26300`, build `26300`, display version `26H2`. |
| Compatibility of this exact Windows release | **NEEDS VERIFICATION** | Compatibility with the not-yet-selected upstream revision has not been established. OS metadata reports build 26300 while `BuildLabEx` reports a 26100-based release string; confirm the installed release/build through Windows Settings and compare with the pinned upstream support guidance. |
| Development drive capacity | **BLOCKED** | C: is 237.4 GiB total with 12.2 GiB free. The upstream guide gives no fixed native-build disk minimum, but this is not a safe reserve for a large source checkout, dependencies, generated output, and caches. Do not start acquisition/build at this capacity; establish and verify adequate free space for the approved revision first. |
| Git | **READY** | Git for Windows `2.49.0.windows.1` is available. |
| Node.js | **NEEDS VERIFICATION** | Node.js `v24.15.0` resolves as `node`. The planning guide's moving-main snapshot recorded `.nvmrc` `24.22.3`; that is not the selected E1 pin. Confirm the exact version from the approved checkout before use. |
| Node version manager | **MISSING** | `nvm`, `fnm`, `volta`, `nvs`, `mise`, and `asdf` were not found. A manager is recommended for matching upstream Node versions but is not itself an upstream source requirement. |
| Package manager | **MISSING** | `pnpm` and `yarn` were not found. Corepack `0.34.6` is available; use only the version specified by the approved upstream checkout after authorization. npm `11.12.1` is installed but is not a substitute for the upstream-pinned package manager. |
| Python | **NEEDS VERIFICATION** | Python 3.13.9 is returned by `python` and the `py` launcher; `python3` returns Python 3.13.14. The launcher also lists Python 3.10. All reported interpreters are 64-bit. Verify the supported `node-gyp`/native-module Python version at the pinned revision and select one consistent interpreter. |
| Visual Studio / MSVC C++ workload | **MISSING** | Visual Studio Community 2026 is installed, but `vswhere` did not find the MSVC x86/x64 tools component or C++ workload. No `cl` or `msbuild` command was found. |
| Windows SDK | **MISSING** | No Windows Kits 10 SDK include directory or installed SDK registry root was detected. The approved upstream guide currently references Windows 11 SDK 26100 components; re-check the pinned revision. |
| Processor architecture and cores | **READY** | Intel Core i5-8265U, AMD64 processor architecture, 4 physical cores and 8 logical processors. |
| RAM | **NEEDS VERIFICATION** | 7.8 GiB installed. The build plan cites 6 GiB minimum and 8 GiB recommended for an upstream development-container configuration, not a guaranteed native-build sizing rule. This machine is near that recommendation; memory pressure during native builds is possible. |
| Relevant environment variables | **READY** | No values were printed. `NODE_OPTIONS`, npm prefix/registry overrides, `PYTHONHOME`, `PYTHONPATH`, `GYP_MSVS_VERSION`, Visual Studio/SDK overrides, `CC`, `CXX`, `MSYSTEM`, WSL distribution, and Electron mirror variables were unset. |
| Shell/toolchain-path conflicts | **NEEDS VERIFICATION** | MSYS-related and WindowsApps entries are present in `PATH`; `bash.exe` and `wsl.exe` are available. Their exact path values were withheld. Run later build commands from native PowerShell or the appropriate Visual Studio developer shell, not WSL or an MSYS shell, and verify native tools resolve first. |

## Installed tools and versions

| Tool | Detected |
| --- | --- |
| Windows | Windows 11 Pro, 64-bit, version `10.0.26300` / build `26300`, display version `26H2` |
| CPU | Intel Core i5-8265U, AMD64, 4 cores / 8 logical processors |
| Memory | 7.8 GiB |
| C: drive | 237.4 GiB total / 12.2 GiB free |
| Git | `2.49.0.windows.1` |
| Node.js | `v24.15.0` |
| npm | `11.12.1` |
| Corepack | `0.34.6` |
| pnpm / Yarn | Not found |
| Python | `python`: 3.13.9; `python3`: 3.13.14; `py` also lists 3.10 |
| Visual Studio | Community 2026 `18.7.11919.86`; C++ tools/workload not detected |
| Windows SDK | Not detected |
| Additional commands | `bash` and `wsl` available; `cl`, `msbuild`, `cmake`, and `ninja` not found |

The absence of CMake or Ninja is recorded for awareness; this inspection did not establish them as independent prerequisites for the selected upstream revision.

## Environment variables inspected

Only set/unset status was inspected; values were not recorded. The following were unset: `NODE_OPTIONS`, `NPM_CONFIG_PREFIX`, `NPM_CONFIG_REGISTRY`, `PYTHONHOME`, `PYTHONPATH`, `GYP_MSVS_VERSION`, `VSINSTALLDIR`, `VCToolsInstallDir`, `WindowsSdkDir`, `CC`, `CXX`, `MSYSTEM`, `WSL_DISTRO_NAME`, and `ELECTRON_MIRROR`.

`PATH` was not printed. The inspection detected MSYS-related and WindowsApps entries. Git Bash/MSYS and WSL can cause the wrong shell or native tool to be selected if used inadvertently; use a native Windows shell for the planned build.

## Missing prerequisites and recommended steps

These are recommendations only; nothing was installed or changed during this assessment.

1. **Resolve disk capacity first.** Increase available workspace capacity or free space through an approved process, then verify sufficient room for the exact checkout, dependencies, native build output, and caches. The current upstream planning guide specifies no fixed disk threshold, so size against the approved revision rather than treating an invented minimum as authoritative.
2. **Confirm OS support.** Verify the Windows release/build shown in Settings and compare it with the exact upstream revision's native Windows support guidance. Resolve the 26300 versus 26100-based build metadata difference before the build.
3. **Add the required C++ toolchain through Visual Studio Installer.** For the approved upstream revision, install its supported Visual Studio C++ workload, MSVC x86/x64 tools, Windows SDK, and any specifically required Spectre-mitigated runtime, ATL, or MFC components.
4. **Select a Node version management approach.** After the upstream revision is approved, install/use a suitable version manager if needed and select the revision's exact `.nvmrc` version. Do not rely on the current global Node version unless it matches.
5. **Provision the upstream-pinned package manager.** Use the exact `packageManager` declaration from the approved checkout. Corepack is present, but pnpm is not currently available; do not install or activate it until authorized.
6. **Choose and verify one Python interpreter.** Confirm the pinned revision's `node-gyp` requirements, select a supported interpreter, and ensure the native build shell resolves that same 64-bit Python consistently as `python`.
7. **Use a native build shell.** Use PowerShell or the supported Visual Studio developer shell. Avoid WSL and MSYS/Git Bash for the native Windows build. Recheck `PATH` resolution for `node`, `python`, `cl`, and Windows SDK tools in that shell.
8. **Re-run this readiness check** after prerequisites are approved and installed. Record actual versions and verify the official upstream scripts before starting a build.

## Compatibility and other blockers

- The exact Code - OSS commit is not selected. The currently documented Node and pnpm versions are only a moving-main snapshot and must not be treated as approved pins.
- Python commands resolve to different 3.13 patch versions; changing interpreter selection may affect native module configuration.
- Visual Studio is installed without the required C++ components, and a Windows SDK was not detected.
- Free space is only 12.2 GiB. This makes source acquisition and building unsafe to begin without a capacity plan.
- MSYS-related PATH entries and WSL availability are not proof of a conflict, but the wrong shell/tool resolution could break a native build.
- The licensing/distribution review remains pending; no source acquisition, dependency install, or build is authorized by this report.

## Final readiness verdict

**BLOCKED / NOT READY for Code - OSS acquisition or build.** The OS architecture, Git, and CPU are suitable foundations. Proceed only after disk capacity is addressed, the exact source revision and supported toolchain are approved, MSVC C++/Windows SDK components and compatible Node/Python/package-manager versions are available, and the separate licensing and explicit authorization gates are cleared.
