const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { discoverExtensions, installExtension, removeExtension, validateManifest } = require("./extension-system.cjs");

test("validates extension manifests and permissions", () => {
  assert.deepEqual(validateManifest({
    id: "sample.extension",
    name: "Sample",
    version: "1.0.0",
    permissions: ["workspace.read"]
  }), {
    id: "sample.extension",
    name: "Sample",
    version: "1.0.0",
    permissions: ["workspace.read"]
  });
  assert.throws(() => validateManifest({
    id: "sample",
    name: "Sample",
    version: "1.0.0",
    permissions: ["shell.unrestricted"]
  }), /unsupported permissions/);
});

test("discovers, installs, and removes approved extensions", async (t) => {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-extensions-"));
  const root = path.join(parent, "registry");
  const source = path.join(parent, "source");
  t.after(() => fs.rm(parent, { recursive: true, force: true }));
  await fs.mkdir(source);
  await fs.writeFile(path.join(source, "extension.json"), JSON.stringify({
    id: "sample.extension",
    name: "Sample",
    version: "1.0.0",
    permissions: ["workspace.read"]
  }));

  assert.deepEqual(await discoverExtensions(root), []);
  const approved = await installExtension(root, source, async () => true);
  assert.equal(approved.id, "sample.extension");
  assert.equal((await discoverExtensions(root))[0].name, "Sample");
  await assert.rejects(removeExtension(root, "sample.extension", async () => false), /explicit approval/);
  assert.deepEqual(await removeExtension(root, "sample.extension", async () => true), { id: "sample.extension" });
});
