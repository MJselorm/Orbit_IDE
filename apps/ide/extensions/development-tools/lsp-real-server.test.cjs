const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { fileURLToPath, pathToFileURL } = require("node:url");
const { test } = require("node:test");
const { resolveLanguageServer } = require("./lsp-config.cjs");
const { createLspManager } = require("./lsp-manager.cjs");

async function createWorkspace() {
  return fs.mkdtemp(path.join(os.tmpdir(), "orbit-real-lsp-"));
}

function waitFor(events, predicate, timeoutMs = 20_000) {
  const existing = events.find(predicate);
  if (existing) return Promise.resolve(existing);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      clearInterval(interval);
      reject(new Error(`Timed out waiting for real language-server output: ${JSON.stringify(events.slice(-8))}`));
    }, timeoutMs);
    const interval = setInterval(() => {
      const event = events.find(predicate);
      if (!event) return;
      clearTimeout(timer);
      clearInterval(interval);
      resolve(event);
    }, 20);
  });
}

function createManager(root, events) {
  return createLspManager({
    getWorkspaceRoot: async () => root,
    resolveServer: resolveLanguageServer,
    approveWorkspace: async () => true,
    approveServerLaunch: async () => true,
    startTimeoutMs: 30_000,
    requestTimeoutMs: 20_000,
    onEvent: (event) => events.push(event)
  });
}

function isSameFileUri(uri, filePath) {
  try {
    const actual = path.resolve(fileURLToPath(uri));
    const expected = path.resolve(filePath);
    return process.platform === "win32"
      ? actual.toLowerCase() === expected.toLowerCase()
      : actual === expected;
  } catch {
    return false;
  }
}

test("TypeScript Language Server serves completions, diagnostics, and navigation requests", { timeout: 90_000 }, async () => {
  const root = await createWorkspace();
  const events = [];
  const manager = createManager(root, events);
  const file = path.join(root, "sample.ts");
  const text = [
    "export function greet(name: string): string { return name.toUpperCase(); }",
    "const user = { name: 7 };",
    "greet(user.name);",
    "user."
  ].join("\n");
  await fs.writeFile(file, text, "utf8");

  try {
    assert.equal((await manager.start("typescript", 71)).state, "ready");
    const handle = "real-typescript-document-0001";
    manager.openDocument({
      handle,
      ownerId: 71,
      language: "typescript",
      relativePath: "sample.ts",
      uri: pathToFileURL(file).href,
      languageId: "typescript",
      text
    });

    const diagnostics = await waitFor(events, (event) =>
      event.type === "diagnostics" && event.language === "typescript" &&
      event.diagnostics.some((diagnostic) =>
        diagnostic.severity === 1 && diagnostic.message.toLowerCase().includes("string")
      )
    );
    assert.ok(
      diagnostics.diagnostics.some((diagnostic) => diagnostic.message.toLowerCase().includes("string")),
      JSON.stringify(diagnostics.diagnostics)
    );

    const completion = await manager.request({
      handle,
      ownerId: 71,
      requestId: "real-ts-completion-0001",
      method: "textDocument/completion",
      params: { position: { line: 3, character: 5 }, context: { triggerKind: 2, triggerCharacter: "." } }
    });
    const completionItems = Array.isArray(completion) ? completion : completion.items;
    assert.ok(completionItems.some((item) => item.label === "name"), "expected a TypeScript member completion");

    const hover = await manager.request({
      handle,
      ownerId: 71,
      requestId: "real-ts-hover-000001",
      method: "textDocument/hover",
      params: { position: { line: 0, character: 20 } }
    });
    assert.ok(hover?.contents);

    const definition = await manager.request({
      handle,
      ownerId: 71,
      requestId: "real-ts-definition-001",
      method: "textDocument/definition",
      params: { position: { line: 2, character: 1 } }
    });
    assert.ok((Array.isArray(definition) ? definition : [definition]).some(
      (location) => isSameFileUri(location?.uri ?? location?.targetUri, file)
    ), JSON.stringify(definition));

    const references = await manager.request({
      handle,
      ownerId: 71,
      requestId: "real-ts-references-001",
      method: "textDocument/references",
      params: { position: { line: 0, character: 20 }, context: { includeDeclaration: true } }
    });
    assert.ok(Array.isArray(references) && references.length >= 2);

    const rename = await manager.request({
      handle,
      ownerId: 71,
      requestId: "real-ts-rename-0001",
      method: "textDocument/rename",
      params: { position: { line: 2, character: 2 }, newName: "welcome" }
    });
    assert.ok(rename?.changes || rename?.documentChanges);

    await manager.request({
      handle,
      ownerId: 71,
      requestId: "real-ts-codeaction-001",
      method: "textDocument/codeAction",
      params: {
        range: { start: { line: 1, character: 0 }, end: { line: 2, character: 20 } },
        context: { diagnostics: [] }
      }
    });
    await manager.request({
      handle,
      ownerId: 71,
      requestId: "real-ts-formatting-001",
      method: "textDocument/formatting",
      params: { options: { tabSize: 2, insertSpaces: true } }
    });
    await manager.request({
      handle,
      ownerId: 71,
      requestId: "real-ts-signature-001",
      method: "textDocument/signatureHelp",
      params: { position: { line: 2, character: 7 }, context: { triggerKind: 1 } }
    });

    manager.closeDocument(handle);
    assert.equal((await manager.restart("typescript", 71)).state, "ready");
    await manager.stop("typescript", 71);
  } finally {
    await manager.stopAll({ clearWorkspace: true });
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("Pyright Language Server serves Python diagnostics and completion", { timeout: 90_000 }, async () => {
  const root = await createWorkspace();
  const events = [];
  const manager = createManager(root, events);
  const file = path.join(root, "sample.py");
  const text = [
    "def greet(name: str) -> str:",
    "    return name.upper()",
    "",
    "greet(123)",
    "name = 'Ada'",
    "name."
  ].join("\n");
  await fs.writeFile(file, text, "utf8");

  try {
    assert.equal((await manager.start("python", 72)).state, "ready");
    const handle = "real-python-document-0001";
    manager.openDocument({
      handle,
      ownerId: 72,
      language: "python",
      relativePath: "sample.py",
      uri: pathToFileURL(file).href,
      languageId: "python",
      text
    });

    const diagnostics = await waitFor(events, (event) =>
      event.type === "diagnostics" && event.language === "python" &&
      event.diagnostics.length > 0
    );
    assert.ok(diagnostics.diagnostics.some((diagnostic) => diagnostic.message.length > 0));

    const completion = await manager.request({
      handle,
      ownerId: 72,
      requestId: "real-py-completion-0001",
      method: "textDocument/completion",
      params: { position: { line: 5, character: 5 }, context: { triggerKind: 2, triggerCharacter: "." } }
    });
    const items = Array.isArray(completion) ? completion : completion?.items;
    assert.ok(items.some((item) => item.label === "upper"), `expected a Pyright string-member completion: ${JSON.stringify(items.slice(0, 20))}`);
    manager.closeDocument(handle);
  } finally {
    await manager.stopAll({ clearWorkspace: true });
    await fs.rm(root, { recursive: true, force: true });
  }
});
