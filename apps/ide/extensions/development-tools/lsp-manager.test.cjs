const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { after, before, test } = require("node:test");
const { createIncrementalChange, createLspManager, createServerEnvironment } = require("./lsp-manager.cjs");

const fakeServer = String.raw`
let input = Buffer.alloc(0);
function send(message) {
  const body = Buffer.from(JSON.stringify(message), "utf8");
  process.stdout.write(Buffer.concat([Buffer.from("Content-Length: " + body.length + "\r\n\r\n"), body]));
}
function handle(message) {
  if (message.method === "initialize") {
    send({ jsonrpc: "2.0", id: message.id, result: {
      capabilities: {
        textDocumentSync: { openClose: true, change: 2, save: { includeText: true } },
        completionProvider: { triggerCharacters: ["."] },
        hoverProvider: true,
        definitionProvider: true,
        referencesProvider: true,
        renameProvider: true,
        codeActionProvider: true,
        documentFormattingProvider: true,
        signatureHelpProvider: { triggerCharacters: ["("] }
      }
    }});
  } else if (message.method === "textDocument/didOpen" || message.method === "textDocument/didChange") {
    const document = message.params.textDocument;
    send({ jsonrpc: "2.0", method: "textDocument/publishDiagnostics", params: {
      uri: document.uri,
      version: document.version,
      diagnostics: [{ range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } }, severity: 1, message: "fake diagnostic" }]
    }});
    send({ jsonrpc: "2.0", method: "window/logMessage", params: { message: message.method } });
  } else if (message.method === "textDocument/completion") {
    send({ jsonrpc: "2.0", id: message.id, result: { isIncomplete: false, items: [{ label: "genuine-protocol-result", kind: 1 }] } });
  } else if (message.method === "textDocument/hover") {
    if (message.params.position.line === 99) return;
    if (message.params.position.line === 98) {
      process.exit(9);
      return;
    }
    send({ jsonrpc: "2.0", id: message.id, result: { contents: { kind: "markdown", value: "**hover from server**" } } });
  } else if (message.method === "textDocument/definition") {
    send({ jsonrpc: "2.0", id: message.id, result: [{ uri: message.params.textDocument.uri, range: { start: { line: 0, character: 0 }, end: { line: 0, character: 4 } } }] });
  } else if (message.method === "textDocument/references") {
    send({ jsonrpc: "2.0", id: message.id, result: [] });
  } else if (message.method === "textDocument/rename") {
    send({ jsonrpc: "2.0", id: message.id, result: { changes: {} } });
  } else if (message.method === "textDocument/codeAction") {
    send({ jsonrpc: "2.0", id: message.id, result: [] });
  } else if (message.method === "textDocument/formatting") {
    send({ jsonrpc: "2.0", id: message.id, result: [] });
  } else if (message.method === "textDocument/signatureHelp") {
    send({ jsonrpc: "2.0", id: message.id, result: { signatures: [], activeSignature: 0, activeParameter: 0 } });
  } else if (message.method === "shutdown") {
    send({ jsonrpc: "2.0", id: message.id, result: null });
  } else if (message.method === "exit") {
    process.exit(0);
  } else if (message.method === "$/cancelRequest") {
    send({ jsonrpc: "2.0", method: "window/logMessage", params: { message: "cancel received" } });
  }
}
process.stdin.on("data", (chunk) => {
  input = Buffer.concat([input, chunk]);
  while (true) {
    const separator = input.indexOf("\r\n\r\n");
    if (separator < 0) break;
    const length = Number(input.subarray(0, separator).toString("ascii").split(":")[1].trim());
    const start = separator + 4;
    if (input.length - start < length) break;
    const message = JSON.parse(input.subarray(start, start + length).toString("utf8"));
    input = input.subarray(start + length);
    handle(message);
  }
});
`;

let workspaceRoot;

before(async () => {
  workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-lsp-manager-"));
});

after(async () => {
  await fs.rm(workspaceRoot, { recursive: true, force: true });
});

function createManager({ approveWorkspace = async () => true, approveServerLaunch = async () => true, onEvent = () => {} } = {}) {
  return createLspManager({
    getWorkspaceRoot: async () => workspaceRoot,
    resolveServer: async () => ({
      name: "Fake LSP",
      command: process.execPath,
      args: ["-e", fakeServer]
    }),
    approveWorkspace,
    approveServerLaunch,
    spawnProcess: spawn,
    onEvent,
    startTimeoutMs: 3000,
    requestTimeoutMs: 1500
  });
}

function waitFor(events, predicate, timeoutMs = 3000) {
  const current = events.find(predicate);
  if (current) return Promise.resolve(current);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      clearInterval(interval);
      reject(new Error("Timed out waiting for language-server event."));
    }, timeoutMs);
    const interval = setInterval(() => {
      const event = events.find(predicate);
      if (!event) return;
      clearTimeout(timer);
      clearInterval(interval);
      resolve(event);
    }, 10);
  });
}

test("launches only after workspace trust and server approval, then routes genuine JSON-RPC requests", async () => {
  const events = [];
  const manager = createManager({ onEvent: (event) => events.push(event) });
  const started = await manager.start("typescript", 41);
  assert.equal(started.state, "ready");
  assert.equal(started.serverName, "Fake LSP");

  const handle = "editor-handle-0001";
  const uri = pathToFileURL(path.join(workspaceRoot, "sample.ts")).href;
  manager.openDocument({
    handle,
    ownerId: 41,
    language: "typescript",
    relativePath: "sample.ts",
    uri,
    languageId: "typescript",
    text: "const sample = 1;"
  });
  assert.throws(() => manager.changeDocument(handle, 42, "not authorized"), /not owned/);
  assert.throws(() => manager.closeDocument(handle, 42), /not owned/);
  const initialDiagnostics = await waitFor(events, (event) => event.type === "diagnostics");
  assert.equal(initialDiagnostics.path, "sample.ts");
  assert.equal(initialDiagnostics.diagnostics[0].message, "fake diagnostic");

  const completion = await manager.request({
    handle,
    ownerId: 41,
    language: "typescript",
    requestId: "completion-0001",
    method: "textDocument/completion",
    params: { position: { line: 0, character: 6 } }
  });
  assert.equal(completion.items[0].label, "genuine-protocol-result");
  assert.throws(() => manager.request({
    handle,
    ownerId: 41,
    language: "python",
    requestId: "wrong-language",
    method: "textDocument/completion",
    params: { position: { line: 0, character: 6 } }
  }), /language does not match/);

  const hover = await manager.request({
    handle,
    ownerId: 41,
    requestId: "hover-000001",
    method: "textDocument/hover",
    params: { position: { line: 0, character: 6 } }
  });
  assert.equal(hover.contents.value, "**hover from server**");

  const beforeChange = events.filter((event) => event.type === "diagnostics").length;
  manager.changeDocument(handle, 41, "const sample = 2;");
  await waitFor(events, (event) => event.type === "diagnostics" && event.version === 2);
  assert.equal(events.filter((event) => event.type === "diagnostics").length, beforeChange + 1);
  manager.saveDocument(handle, 41);
  manager.closeDocument(handle, 41);
  await waitFor(events, (event) => event.type === "log" && event.message === "textDocument/didChange");
  await manager.stop("typescript", 41);
  assert.equal(manager.status("typescript").state, "stopped");
});

test("cancels outstanding requests and reports unexpected server crashes", async () => {
  const events = [];
  const manager = createManager({ onEvent: (event) => events.push(event) });
  await manager.start("typescript", 52);
  const handle = "editor-handle-0002";
  manager.openDocument({
    handle,
    ownerId: 52,
    language: "typescript",
    relativePath: "crash.ts",
    uri: pathToFileURL(path.join(workspaceRoot, "crash.ts")).href,
    languageId: "typescript",
    text: "const crash = true;"
  });

  const cancelled = manager.request({
    handle,
    ownerId: 52,
    requestId: "cancel-000001",
    method: "textDocument/hover",
    params: { position: { line: 99, character: 0 } }
  });
  manager.cancelRequest(52, "cancel-000001");
  await assert.rejects(cancelled, { name: "AbortError" });
  await waitFor(events, (event) => event.type === "log" && event.message === "cancel received");

  const crash = manager.request({
    handle,
    ownerId: 52,
    requestId: "crash-000001",
    method: "textDocument/hover",
    params: { position: { line: 98, character: 0 } }
  });
  await assert.rejects(crash, /exited with code 9/);
  const failure = await waitFor(events, (event) => event.type === "status" && event.status.state === "error");
  assert.match(failure.status.message, /exited with code 9/);
  manager.closeDocument(handle, 52);
});

test("denied workspace trust or launch approval never spawns a process", async () => {
  let spawnCount = 0;
  const manager = createLspManager({
    getWorkspaceRoot: async () => workspaceRoot,
    resolveServer: async () => ({ command: process.execPath, args: ["-e", fakeServer] }),
    approveWorkspace: async () => false,
    approveServerLaunch: async () => true,
    spawnProcess: (...args) => { spawnCount += 1; return spawn(...args); }
  });
  assert.equal((await manager.start("python", 61)).state, "blocked");
  assert.equal(spawnCount, 0);

  const launchDenied = createLspManager({
    getWorkspaceRoot: async () => workspaceRoot,
    resolveServer: async () => ({ command: process.execPath, args: ["-e", fakeServer] }),
    approveWorkspace: async () => true,
    approveServerLaunch: async () => false,
    spawnProcess: (...args) => { spawnCount += 1; return spawn(...args); }
  });
  assert.equal((await launchDenied.start("python", 62)).state, "blocked");
  assert.equal(spawnCount, 0);
});

test("computes UTF-16 incremental changes without splitting surrogate pairs", () => {
  assert.deepEqual(createIncrementalChange("a\ncat\n", "a\ncafé\n"), {
    range: { start: { line: 1, character: 2 }, end: { line: 1, character: 3 } },
    rangeLength: 1,
    text: "fé"
  });
  const emoji = createIncrementalChange("a😀b", "a🧪b");
  assert.equal(emoji.range.start.character, 1);
  assert.equal(emoji.range.end.character, 3);
  assert.equal(emoji.rangeLength, 2);
  assert.equal(emoji.text, "🧪");
});

test("keeps secrets and arbitrary environment variables out of language-server processes", () => {
  assert.deepEqual(createServerEnvironment({
    PATH: "C:\\tools",
    HOME: "C:\\Users\\dev",
    OPENAI_API_KEY: "secret",
    NODE_OPTIONS: "--require malicious.js",
    CUSTOM_SETTING: "private"
  }), {
    PATH: "C:\\tools",
    HOME: "C:\\Users\\dev"
  });
});
