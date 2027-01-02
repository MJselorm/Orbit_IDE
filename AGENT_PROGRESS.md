# Agent Progress

## Current milestone
M7 — Programming Practical Examination Environment

## Current task
Documentation-wide product and architecture alignment: practical examinations are the active product focus; AI sidebar and autonomous-agent development are retained but deferred.

## Decisions requiring approval
Tracked from ADR 0007 and currently blocking only workspace-trust/autonomy implementation:

1. Workspace-trust enrollment method.
2. Global/workspace/team/agent policy precedence.
3. Default autonomy mode.
4. Trusted-operation allowlist and duration.
5. Emergency-cancellation scope and authority.

ADR 0007 remains unresolved. No workspace-trust inheritance, policy precedence, broad trusted-operation exemption, or autonomous-mode selection may be implemented until these decisions are explicitly approved.

ADR 0006 additionally blocks upstream acquisition, third-party bundling, installer/public distribution, and licensing claims pending qualified legal and artifact review. The review boundaries and choices are documented in `docs/technical/E1-DISTRIBUTION-PLAN.md`.

Extension activation is also not approved or implemented: choose an isolation and permission-enforcement model before executing installed extension code.

## Completed in this session
- Completed M4.6 completion and capability checklists after implementation verification.
- Completed M4.7 tool-system checklist after reviewing schemas, execution, approval, events, cancellation, and workspace scoping.
- Updated file-operation permissions, preserving per-file approval as incomplete.
- Implemented command-risk classification and undisclosed shell-command blocking.
- Added exact-command, working-directory, reason, script, and classification review to the agent approval dialog.
- Added command-policy unit tests.
- Added loopback-origin and bearer-auth validation to the Python local API.
- Added per-file checkbox selection to AI file-change proposals.
- Added verified PDF text extraction for workspace attachments.
- Implemented and verified five specialized M4.9 agent role contracts.
- Added a testing workflow and role-specific orchestration instructions.
- Added ADR 0007 with workspace-trust/autonomy alternatives and approval-required decisions.
- Implemented centralized M4.10 role handoffs, conflict detection, dependency tracking, and execution sequencing.
- Added project templates for empty, Python, Node.js, and Web workspaces.
- Added an extension manifest/registry foundation with discovery, install/remove approval, and permission validation.
- Added bounded persistent project memory connected to project-context retrieval.
- Added project-specific `.orbit.json` configuration and workspace-profile listing.
- Added redacted Electron diagnostic logging and crash-event capture.
- Added central M4.10 role handoff and conflict coordination.
- Added serialized, atomic workspace-state updates so concurrent session/recent-workspace writes cannot truncate or overwrite recovery snapshots.
- Surfaced workspace restoration failures to the user instead of silently treating them as no saved session.
- Restricted renderer navigation to the configured local app origin or built entry file; external windows now accept HTTP(S) only.
- Made uncaught main-process errors and unhandled rejections fatal after attempting diagnostic persistence, avoiding unsafe continued execution.
- Added Settings UI to install/list/remove metadata-only extensions and show declared permissions; runtime activation remains disabled pending an isolation/permission approval.
- Disposed terminal IPC subscriptions on close/exit. A real Windows PTY interaction test emitted output and exited, but the Node test worker retained a ConPTY handle; the test was removed rather than leave a hanging/flaky test. Actual terminal UI verification remains blocked by active user input.
- Lazy-loaded Monaco so editor code is fetched on first editor use rather than during welcome-screen startup.
- Added explicit Auto/specialist workflow delegation in the Agent panel; selected roles now override intent-based suggestions, while Auto retains the existing intent router.
- Made agent handoff history legible by showing named roles and prerequisites, and labeled responses with the responsible specialized role.
- Reworked command approval into an inline, per-action review that displays the exact command, working directory, reason, and risk details before an explicit Allow once/Deny decision. No persistent trust or workspace-wide exemption was added.
- Reworked the workbench shell to follow the Figma layout: dark navy palette, narrower Explorer, central editor/developer area, right-side Agents panel, and visible terminal panel by default.
- Aligned the Agent panel's task selection, delegation, activity, approval, and follow-up controls with the accessible Figma frame.
- Extracted terminal-session cleanup into a testable helper and added targeted tests for subscription disposal and PTY termination on explicit close.

## Files changed
- `apps/ide/extensions/development-tools/command-policy.cjs`
- `apps/ide/extensions/development-tools/command-policy.test.cjs`
- `apps/ide/extensions/development-tools/intent-router.cjs`
- `apps/ide/extensions/development-tools/intent-router.test.cjs`
- `apps/ide/extensions/development-tools/terminal-lifecycle.cjs`
- `apps/ide/extensions/development-tools/terminal-lifecycle.test.cjs`
- `apps/ide/extensions/development-tools/main.js`
- `apps/ide/extensions/development-tools/package.json`
- `apps/ide/extensions/development-tools/src/components/AgentPanel.tsx`
- `apps/ide/extensions/development-tools/src/types/bridge.d.ts`
- `apps/ide/extensions/development-tools/workspace-state.cjs`
- `apps/ide/extensions/development-tools/workspace-state.test.cjs`
- `apps/ide/extensions/development-tools/renderer-navigation.cjs`
- `apps/ide/extensions/development-tools/renderer-navigation.test.cjs`
- `apps/ide/extensions/development-tools/src/App.tsx`
- `apps/ide/extensions/development-tools/src/components/Sidebar.tsx`
- `apps/ide/extensions/development-tools/src/styles/app.css`
- `apps/ide/extensions/development-tools/README.md`
- `apps/ide/extensions/development-tools/package.json`
- `TODO.md`
- `AGENT_PROGRESS.md`

## Verification
- `node --test command-policy.test.cjs`: 2 tests passed.
- `npm run typecheck`: passed.
- `npm run build`: passed; Vite reported only large-bundle warnings.
- `pytest tests/test_api.py -q --basetemp=.pytest-tmp`: 1 passed.
- `npm run test:ai`: 35 tests passed.
- Full Python service suite: 20 tests passed.
- Specialized-role targeted Python tests: 11 passed.
- Full desktop workspace suite: 8 passed.
- Git suite: 3 passed.
- Debugger suite: 2 passed.
- Full desktop AI suite: 35 passed.
- Full Python service suite: 22 passed.
- TypeScript typecheck: passed.
- Production Vite build: passed.
- M5 foundation tests: 4 passed.
- M6 diagnostic tests: 2 passed.
- Full Python service suite: 23 passed.
- M5 foundation suite: 5 passed.
- M6 diagnostic suite: 2 passed.
- Project-memory suite: 1 passed.
- Final production Vite build: passed.
- Workspace-state recovery tests: 3 passed (concurrent writes, preservation after failed update, state normalization).
- Renderer navigation security tests: 2 passed.
- `npm audit --offline`: 0 vulnerabilities reported for the desktop lockfile; an online/current-advisory audit remains unverified.
- Targeted orchestration/API tests: 9 passed; includes restart recovery and explicit review before uncertain retries.
- Focused desktop workspace tests: 8 passed; Git integration tests: 3 passed; debugger protocol tests: 2 passed.
- `npm run typecheck`: passed after removing the remaining static Monaco import.
- Agent delegation routing tests: 6 passed.
- Specialized-agent workflow tests: 3 passed.
- Orchestration tests: 8 passed.
- `npm run typecheck` and production renderer build passed after the Agent panel changes.
- Agent routing and PTY lifecycle tests: 8 passed; TypeScript check and production build passed after the terminal lifecycle changes.
- `npm run typecheck` and production build passed after the Figma-aligned workbench layout changes.
- Inspected the production browser preview at 1024x768 with no horizontal overflow; measured pane bounds at 1440x900. The preview has no workspace, so it displays the Welcome state rather than a populated project/editor/terminal.
- Real Windows `node-pty` interaction emitted output, resized, and exited after explicit termination. The installed ConPTY helper emitted `AttachConsole failed`; natural shell exit cleanup remains unresolved, so this is not counted as production-ready terminal verification.
- Final production Vite build passed after lazy-loading Monaco and adding the extension manager. Initial renderer JavaScript fell from 4,770.08 kB (1,233.99 kB gzip) to 679.24 kB (188.27 kB gzip); Monaco moved to a separate 4,089.63 kB chunk loaded on first editor use.
- M5 templates/extension registry/workspace-config tests: 5 passed.
- Extension Settings UI passes TypeScript and production build checks; live interaction remains unverified because the existing Electron window was receiving user input.
- Synthetic 10,000-flat-file workspace scan: 159 ms; Node heap increased 2.15 MB. Renderer, nested workspace, editor-model, and total-process memory remain unmeasured.

## Outstanding issues
- Workspace trust modes and configurable autonomy remain blocked by ADR 0007 and ADR 0004.
- ADR 0007 proposes safe-default alternatives and identifies decisions requiring approval.
- Specialized agents, M5 ecosystem features, and M6 distribution/security/reliability tasks require additional product and implementation work.
- The repository currently has no commits on the `master` branch, so no Git commit or clean baseline is available.
- Live terminal/PTy, Git UI, debugger UI, remote development, extension ecosystem, installer, and distribution remain unverified or not implemented.
- Unsaved editor buffers are not recovered after a crash. Workspace/tab snapshots are atomic but do not include editor contents.
- Electron navigation and fatal-error paths received targeted fixes, but a full Electron security review and current online dependency vulnerability audit remain incomplete.
- The Electron app was interrupted by active user input during a live UI verification attempt; no UI actions or edits to that user's dirty `HI.txt` buffer were made. Terminal, Git-panel, and debugger-panel workflows remain unverified live.
- The real PTY test confirmed input/output/resize/exit, but its test worker retained a ConPTY handle and hung after reporting success; the temporary test was removed. Terminal process cleanup remains a reliability issue to resolve before production claims.
- Windows packaging/installer/signing/updates cannot proceed under ADR 0006 without qualified legal/artifact review and explicit distribution decisions.
- Extension registry metadata validation does not sandbox or enforce permissions for executable code; extension runtime is intentionally not implemented.
- The Figma-aligned workbench was visually verified in a production browser preview, but its populated workspace state and native Electron interactions remain unverified; the preview has no workspace or Electron bridge.
- `node-pty` cleanup after a naturally exited ConPTY remains unresolved. Calling its public `kill()` after natural exit emits an `AttachConsole failed` diagnostic from its helper; avoid that workaround until a clean supported lifecycle is established. The integrated terminal remains unverified end-to-end.

## Next task
Profile renderer and total-process memory on large/nested workspaces and investigate ConPTY cleanup. Verify the Agent panel and extension Settings UI only when the user is not actively interacting with the open app. Keep ADR 0007 and ADR 0006 as separate unresolved gates. Do not make trust/autonomy decisions, execute extensions, or distribute artifacts without the required approval.
