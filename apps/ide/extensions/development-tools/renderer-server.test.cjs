const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createRendererServer } = require("./renderer-server.cjs");

test("serves the built renderer from loopback and rejects traversal and writes", async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-renderer-"));
  const root = path.join(directory, "dist");
  await fs.mkdir(path.join(root, "assets"), { recursive: true });
  await fs.writeFile(path.join(root, "index.html"), "<main>Orbit</main>");
  await fs.writeFile(path.join(root, "assets", "app.js"), "export {};");
  await fs.writeFile(path.join(directory, "private.txt"), "not served");
  t.after(() => fs.rm(directory, { recursive: true, force: true }));

  const renderer = createRendererServer(root);
  const rendererUrl = await renderer.listen();
  t.after(() => renderer.close());

  const entry = await fetch(rendererUrl);
  assert.equal(entry.status, 200);
  assert.equal(entry.headers.get("content-type"), "text/html; charset=utf-8");
  assert.equal(await entry.text(), "<main>Orbit</main>");

  const asset = await fetch(new URL("assets/app.js", rendererUrl));
  assert.equal(asset.status, 200);
  assert.equal(asset.headers.get("content-type"), "text/javascript; charset=utf-8");
  assert.equal(await asset.text(), "export {};");

  const traversal = await fetch(`${new URL(rendererUrl).origin}/..%5cprivate.txt`);
  assert.equal(traversal.status, 403);

  const write = await fetch(rendererUrl, { method: "POST" });
  assert.equal(write.status, 405);
});
