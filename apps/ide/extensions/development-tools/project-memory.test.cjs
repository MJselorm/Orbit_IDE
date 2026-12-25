const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { appendProjectMemory, clearProjectMemory, readProjectMemory } = require("./project-memory.cjs");

test("persists bounded project memory outside workspace files", async (t) => {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-memory-"));
  const storage = path.join(parent, "memory");
  const workspace = path.join(parent, "project");
  t.after(() => fs.rm(parent, { recursive: true, force: true }));
  await fs.mkdir(workspace);

  await appendProjectMemory(storage, workspace, "The project uses FastAPI and React.");
  assert.deepEqual(await readProjectMemory(storage, workspace), [
    "The project uses FastAPI and React."
  ]);
  await clearProjectMemory(storage, workspace);
  assert.deepEqual(await readProjectMemory(storage, workspace), []);
});
