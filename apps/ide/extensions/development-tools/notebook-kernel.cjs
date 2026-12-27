const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const readline = require("node:readline");

const MAX_CELL_SOURCE_LENGTH = 1024 * 1024;
const MAX_CELL_OUTPUT_LENGTH = 1024 * 1024;

const KERNEL_SCRIPT = String.raw`import ast
import contextlib
import io
import json
import sys
import traceback

namespace = {"__name__": "__main__"}
for line in sys.stdin:
    try:
        request = json.loads(line)
        stdout_capture = io.StringIO()
        stderr_capture = io.StringIO()
        result_text = None
        error_text = None
        try:
            tree = ast.parse(request["code"], mode="exec")
            with contextlib.redirect_stdout(stdout_capture), contextlib.redirect_stderr(stderr_capture):
                if tree.body and isinstance(tree.body[-1], ast.Expr):
                    preceding = ast.Module(body=tree.body[:-1], type_ignores=[])
                    if preceding.body:
                        exec(compile(preceding, "<notebook>", "exec"), namespace)
                    result = eval(compile(ast.Expression(tree.body[-1].value), "<notebook>", "eval"), namespace)
                    if result is not None:
                        result_text = repr(result)
                else:
                    exec(compile(tree, "<notebook>", "exec"), namespace)
        except BaseException:
            error_text = traceback.format_exc()
        response = {
            "requestId": request.get("requestId"),
            "stdout": stdout_capture.getvalue(),
            "stderr": stderr_capture.getvalue(),
            "result": result_text,
            "error": error_text
        }
        sys.stdout.write(json.dumps(response) + "\n")
        sys.stdout.flush()
    except BaseException:
        sys.stdout.write(json.dumps({"requestId": None, "error": traceback.format_exc()}) + "\n")
        sys.stdout.flush()
`;

function limitedText(value) {
  if (typeof value !== "string") return "";
  if (value.length <= MAX_CELL_OUTPUT_LENGTH) return value;
  return `${value.slice(0, MAX_CELL_OUTPUT_LENGTH)}\n[Output truncated by Orbit.]`;
}

function createNotebookKernelManager({ spawnProcess = spawn } = {}) {
  const kernels = new Map();

  function closeKernel(kernelId) {
    const kernel = kernels.get(kernelId);
    if (!kernel) return;
    kernels.delete(kernelId);
    kernel.child.kill();
    const error = new Error("The notebook kernel was closed.");
    for (const pending of kernel.pending.values()) pending.reject(error);
    kernel.pending.clear();
  }

  function closeOwner(ownerId) {
    for (const [kernelId, kernel] of kernels) {
      if (kernel.ownerId === ownerId) closeKernel(kernelId);
    }
  }

  function closeAll() {
    for (const kernelId of kernels.keys()) closeKernel(kernelId);
  }

  function createKernel({ kernelId, ownerId, cwd, command, env }) {
    if (typeof kernelId !== "string" || !/^[\w-]{1,80}$/.test(kernelId)) {
      throw new Error("A valid notebook kernel ID is required.");
    }
    const args = command === "py" ? ["-3", "-u", "-c", KERNEL_SCRIPT] : ["-u", "-c", KERNEL_SCRIPT];
    const child = spawnProcess(command, args, {
      cwd,
      env,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"]
    });
    const kernel = { child, ownerId, cwd, pending: new Map(), queue: Promise.resolve(), executionCount: 0 };
    kernels.set(kernelId, kernel);
    const output = readline.createInterface({ input: child.stdout });
    output.on("line", (line) => {
      let response;
      try {
        response = JSON.parse(line);
      } catch {
        return;
      }
      const pending = kernel.pending.get(response.requestId);
      if (!pending) return;
      kernel.pending.delete(response.requestId);
      pending.resolve(response);
    });
    child.on("error", (error) => {
      for (const pending of kernel.pending.values()) pending.reject(error);
      kernel.pending.clear();
      if (kernels.get(kernelId) === kernel) kernels.delete(kernelId);
    });
    child.on("exit", (code, signal) => {
      const error = new Error(`The notebook kernel exited${signal ? ` (${signal})` : ` with code ${code}`}.`);
      for (const pending of kernel.pending.values()) pending.reject(error);
      kernel.pending.clear();
      if (kernels.get(kernelId) === kernel) kernels.delete(kernelId);
    });
    return kernel;
  }

  function sendCell(kernel, code) {
    const requestId = randomUUID();
    return new Promise((resolve, reject) => {
      kernel.pending.set(requestId, { resolve, reject });
      kernel.child.stdin.write(`${JSON.stringify({ requestId, code })}\n`, (error) => {
        if (!error) return;
        kernel.pending.delete(requestId);
        reject(error);
      });
    });
  }

  function execute({ kernelId, ownerId, cwd, command, env, code }) {
    if (typeof code !== "string" || code.length > MAX_CELL_SOURCE_LENGTH) {
      throw new Error("Notebook cells must contain less than 1 MB of source code.");
    }
    let kernel = kernels.get(kernelId);
    if (kernel && (kernel.ownerId !== ownerId || kernel.cwd !== cwd)) {
      throw new Error("The notebook kernel is unavailable for this workspace.");
    }
    if (!kernel) kernel = createKernel({ kernelId, ownerId, cwd, command, env });

    const result = kernel.queue.then(async () => {
      const response = await sendCell(kernel, code);
      kernel.executionCount += 1;
      const outputs = [];
      const stdout = limitedText(response.stdout);
      const stderr = limitedText(response.stderr);
      const resultText = limitedText(response.result);
      const errorText = limitedText(response.error);
      if (stdout) outputs.push({ output_type: "stream", name: "stdout", text: stdout });
      if (stderr) outputs.push({ output_type: "stream", name: "stderr", text: stderr });
      if (resultText) outputs.push({ output_type: "execute_result", execution_count: kernel.executionCount, data: { "text/plain": resultText }, metadata: {} });
      if (errorText) {
        const lines = errorText.trimEnd().split("\n");
        const errorLine = lines.at(-1) ?? "Execution failed.";
        const separator = errorLine.indexOf(":");
        outputs.push({
          output_type: "error",
          ename: separator > 0 ? errorLine.slice(0, separator) : "PythonError",
          evalue: separator > 0 ? errorLine.slice(separator + 1).trim() : errorLine,
          traceback: lines
        });
      }
      return { executionCount: kernel.executionCount, outputs };
    });
    kernel.queue = result.catch(() => {});
    return result;
  }

  return { execute, closeKernel, closeOwner, closeAll };
}

module.exports = { createNotebookKernelManager };