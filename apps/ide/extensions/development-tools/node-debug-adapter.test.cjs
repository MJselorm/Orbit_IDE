const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { createNodeDebugAdapter } = require("./node-debug-adapter.cjs");

let directory;
let sourcePath;

before(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-debug-test-"));
  sourcePath = path.join(directory, "debuggee.js");
  await fs.writeFile(sourcePath, [
    "const value = 41;",
    "const answer = value + 1;",
    "console.log(answer);"
  ].join("\n"));
});

after(async () => {
  await fs.rm(directory, { recursive: true, force: true });
});

function waitForEvent(events, eventName, afterCount = 0, timeoutMs = 10000) {
  const existing = events.filter((event) => event.event === eventName)[afterCount];
  if (existing) return Promise.resolve(existing);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      clearInterval(poll);
      reject(new Error(`Timed out waiting for DAP ${eventName} event: ${JSON.stringify(events)}`));
    }, timeoutMs);
    const poll = setInterval(() => {
      const event = events.filter((item) => item.event === eventName)[afterCount];
      if (event) {
        clearTimeout(timer);
        clearInterval(poll);
        resolve(event);
      }
    }, 20);
  });
}

test("supports DAP breakpoints, stepping, stack, scopes, variables, and evaluation", async () => {
  const events = [];
  let exit;
  const adapter = createNodeDebugAdapter({
    sourcePath,
    cwd: directory,
    onEvent: (event) => events.push(event),
    onExit: (code) => { exit = code; }
  });
  const send = async (seq, command, args = {}) => {
    const response = await adapter.request({ seq, type: "request", command, arguments: args });
    assert.equal(response.success, true, response.message);
    return response.body;
  };

  try {
    await adapter.ready;
    await send(1, "initialize", { adapterID: "orbit-node" });
    await send(2, "launch", { program: sourcePath });
    const breakpoints = await send(3, "setBreakpoints", {
      source: { name: "debuggee.js", path: sourcePath },
      breakpoints: [{ line: 2 }]
    });
    assert.ok(breakpoints.breakpoints[0].id);
    await send(4, "configurationDone");

    await waitForEvent(events, "stopped");
    const stack = await send(5, "stackTrace", { threadId: 1 });
    assert.equal(stack.stackFrames[0].line, 2);

    const scopes = await send(6, "scopes", { frameId: 0 });
    const localScope = scopes.scopes.find((scope) => scope.name === "Local");
    assert.ok(localScope);
    const variables = await send(7, "variables", { variablesReference: localScope.variablesReference });
    assert.ok(variables.variables.some((variable) => variable.name === "value" && variable.value === "41"));

    const evaluated = await send(8, "evaluate", { expression: "value + 1", frameId: 0 });
    assert.equal(evaluated.result.value, "42");
    const stoppedCount = events.filter((event) => event.event === "stopped").length;
    await send(9, "next", { threadId: 1 });
    await waitForEvent(events, "stopped", stoppedCount);
    await send(10, "continue", { threadId: 1 });
    await waitForEvent(events, "terminated");
    assert.equal(exit, 0);
    assert.ok(events.some((event) => event.event === "output" && event.body.output.includes("42")));
  } finally {
    adapter.close();
  }
});

test("reports DAP termination after stopping the debuggee", async () => {
  const longRunningSource = path.join(directory, "long-running.js");
  await fs.writeFile(longRunningSource, "setInterval(() => {}, 1000);\n");
  const events = [];
  let exit;
  const adapter = createNodeDebugAdapter({
    sourcePath: longRunningSource,
    cwd: directory,
    onEvent: (event) => events.push(event),
    onExit: (code) => { exit = code; }
  });
  const send = async (seq, command, args = {}) => {
    const response = await adapter.request({ seq, type: "request", command, arguments: args });
    assert.equal(response.success, true, response.message);
    return response.body;
  };

  try {
    await adapter.ready;
    await send(1, "initialize", { adapterID: "orbit-node" });
    await send(2, "launch", { program: longRunningSource });
    await send(3, "configurationDone");
    await send(4, "terminate");
    await waitForEvent(events, "terminated");
    assert.notEqual(exit, undefined);
  } finally {
    adapter.close();
  }
});
