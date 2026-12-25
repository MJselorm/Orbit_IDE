const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { initializeProjectTemplate, listProjectTemplates } = require("./project-templates.cjs");

test("lists project templates and initializes files", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-template-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));

  assert.deepEqual(listProjectTemplates(), [
    { id: "empty", name: "Empty workspace" },
    { id: "python", name: "Python application" },
    { id: "node", name: "Node.js application" },
    { id: "web", name: "Web application" }
  ]);
  const selected = await initializeProjectTemplate(root, "python");
  assert.deepEqual(selected, { id: "python", name: "Python application" });
  assert.match(await fs.readFile(path.join(root, "main.py"), "utf8"), /Hello from Orbit/);
  assert.match(await fs.readFile(path.join(root, "pyproject.toml"), "utf8"), /requires-python/);
});

test("template initialization rejects unknown templates", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-template-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await assert.rejects(
    initializeProjectTemplate(root, "unknown"),
    /Unknown project template/
  );
});
