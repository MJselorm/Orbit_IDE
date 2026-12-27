const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const test = require("node:test");
const { createNotebookKernelManager } = require("./notebook-kernel.cjs");

let pythonAvailable = true;
try {
  execFileSync("python3", ["--version"], { stdio: "ignore" });
} catch {
  pythonAvailable = false;
}

test("notebook kernel preserves variables and returns values and tracebacks", { skip: !pythonAvailable }, async () => {
  const manager = createNotebookKernelManager();
  const options = {
    kernelId: "test-kernel",
    ownerId: 1,
    cwd: process.cwd(),
    command: "python3",
    env: process.env
  };

  try {
    const first = await manager.execute({ ...options, code: "answer = 40\nprint('ready')" });
    assert.deepEqual(first.outputs.map((output) => output.text), ["ready\n"]);
    const second = await manager.execute({ ...options, code: "answer + 2" });
    assert.equal(second.outputs[0].data["text/plain"], "42");
    const failed = await manager.execute({ ...options, code: "1 / 0" });
    assert.equal(failed.outputs.at(-1).output_type, "error");
    assert.equal(failed.outputs.at(-1).ename, "ZeroDivisionError");
    assert.equal(failed.outputs.at(-1).evalue, "division by zero");
  } finally {
    manager.closeAll();
  }
});