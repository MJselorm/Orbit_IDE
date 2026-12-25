const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { listWorkspaceProfiles, readProjectConfig, writeProjectConfig } = require("./workspace-config.cjs");

test("reads and writes project configuration and profiles", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-config-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  assert.deepEqual(await readProjectConfig(root), {});
  await writeProjectConfig(root, {
    profile: "development",
    profiles: [{ id: "development", name: "Development" }]
  });
  assert.equal((await readProjectConfig(root)).profile, "development");
  assert.deepEqual(await listWorkspaceProfiles(root), [
    { id: "development", name: "Development" }
  ]);
});
