const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { resolveLanguageServer } = require("./lsp-config.cjs");

let root;

before(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-lsp-config-"));
});

after(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

test("reads language-specific server command and arguments from .orbit.json", async () => {
  const config = {
    languageServers: {
      python: { name: "Custom Python LSP", command: "python", args: ["-m", "pylsp"] }
    }
  };
  await fs.writeFile(path.join(root, ".orbit.json"), `${JSON.stringify(config)}\n`);

  assert.deepEqual(await resolveLanguageServer(root, "python"), {
    name: "Custom Python LSP",
    command: "python",
    args: ["-m", "pylsp"]
  });
});

test("rejects malformed language-specific configuration", async () => {
  await fs.writeFile(path.join(root, ".orbit.json"), JSON.stringify({
    languageServers: { typescript: "not-an-object" }
  }));
  await assert.rejects(resolveLanguageServer(root, "typescript"), /must be an object/);
});

test("rejects unsupported language configuration", async () => {
  await assert.rejects(resolveLanguageServer(root, "rust"), /No language-server configuration/);
});

test("resolves installed server entry points as direct Node invocations", async () => {
  await fs.rm(path.join(root, ".orbit.json"), { force: true });
  const typescript = await resolveLanguageServer(root, "typescript");
  const python = await resolveLanguageServer(root, "python");

  assert.equal(typescript.command, "node");
  assert.match(typescript.args[0], /typescript-language-server[\\/]lib[\\/]cli\.mjs$/);
  assert.deepEqual(typescript.args.slice(1), ["--stdio"]);
  assert.equal(python.command, "node");
  assert.match(python.args[0], /pyright[\\/]langserver\.index\.js$/);
  assert.deepEqual(python.args.slice(1), ["--stdio"]);
});
