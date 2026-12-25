const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { readWorkspaceState, updateWorkspaceState } = require("./workspace-state.cjs");

test("serializes concurrent workspace-state updates without losing fields", async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-workspace-state-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const statePath = path.join(directory, "workspace-state.json");

  await Promise.all(Array.from({ length: 25 }, (_, index) =>
    updateWorkspaceState(statePath, (state) => ({
      ...state,
      workspaceIds: { ...state.workspaceIds, [`workspace-${index}`]: `id-${index}` }
    }))
  ));

  const state = await readWorkspaceState(statePath);
  assert.equal(Object.keys(state.workspaceIds).length, 25);
  assert.equal(state.workspaceIds["workspace-24"], "id-24");
});

test("keeps the previous snapshot readable if an update fails", async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-workspace-state-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const statePath = path.join(directory, "workspace-state.json");

  await updateWorkspaceState(statePath, (state) => ({ ...state, session: { workspacePath: directory } }));
  await assert.rejects(updateWorkspaceState(statePath, () => {
    throw new Error("failed update");
  }), /failed update/);

  const state = await readWorkspaceState(statePath);
  assert.equal(state.session.workspacePath, directory);
});

test("normalizes malformed state fields without discarding valid fields", async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-workspace-state-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const statePath = path.join(directory, "workspace-state.json");
  await fs.writeFile(statePath, JSON.stringify({
    recent: "invalid",
    session: [],
    workspaceIds: { valid: "id" }
  }));

  const state = await readWorkspaceState(statePath);
  assert.deepEqual(state.recent, []);
  assert.equal(state.session, null);
  assert.equal(state.workspaceIds.valid, "id");
});
