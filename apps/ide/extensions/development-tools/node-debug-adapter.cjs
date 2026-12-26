const { spawn } = require("node:child_process");
const { pathToFileURL } = require("node:url");
const { createUntrustedChildEnvironment } = require("./child-environment.cjs");

const INSPECTOR_START_TIMEOUT_MS = 10000;

function createNodeDebugAdapter({ sourcePath, cwd, onEvent, onExit }) {
  const child = spawn(
    process.execPath,
    ["--inspect-brk=127.0.0.1:0", sourcePath],
    { cwd, env: createUntrustedChildEnvironment(), windowsHide: true }
  );
  const pending = new Map();
  const breakpointsBySource = new Map();
  const scopesByReference = new Map();
  const objectsByReference = new Map();
  let socket;
  let nextProtocolId = 0;
  let nextReference = 0;
  let dapSequence = 0;
  let closed = false;
  let reportTerminationOnExit = false;
  let initialPauseSeen = false;
  let pausedFrames = [];
  let defaultExecutionContextId;
  let resolveInitialPause;
  const initialPause = new Promise((resolve) => {
    resolveInitialPause = resolve;
  });

  function emit(event, body = {}) {
    onEvent({ seq: ++dapSequence, type: "event", event, body });
  }

  function command(method, params = {}) {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error("The Node.js inspector is not connected."));
    }
    const id = ++nextProtocolId;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject, method });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async function connect() {
    const inspectorUrl = await new Promise((resolve, reject) => {
      let output = "";
      const timer = setTimeout(() => reject(new Error("Timed out waiting for the Node.js inspector.")), INSPECTOR_START_TIMEOUT_MS);
      const onData = (chunk) => {
        output += chunk.toString();
        const match = output.match(/Debugger listening on (ws:\/\/127\.0\.0\.1:\d+\/[^\s]+)/);
        if (match) {
          clearTimeout(timer);
          resolve(match[1]);
        }
      };
      child.stderr.on("data", onData);
      child.once("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.once("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`The debuggee exited before the inspector started${code === null ? "" : ` (code ${code})`}.`));
      });
    });

    socket = new WebSocket(inspectorUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Timed out connecting to the Node.js inspector.")), INSPECTOR_START_TIMEOUT_MS);
      socket.addEventListener("open", () => {
        clearTimeout(timer);
        resolve();
      }, { once: true });
      socket.addEventListener("error", () => {
        clearTimeout(timer);
        reject(new Error("Unable to connect to the Node.js inspector."));
      }, { once: true });
    });

    socket.addEventListener("message", ({ data }) => {
      let message;
      try {
        message = JSON.parse(String(data));
      } catch {
        emit("output", { category: "stderr", output: "Received an invalid inspector message.\n" });
        return;
      }
      if (message.id !== undefined) {
        const request = pending.get(message.id);
        if (!request) return;
        pending.delete(message.id);
        if (message.error) {
          request.reject(new Error(message.error.message ?? `Inspector command ${request.method} failed.`));
        } else {
          request.resolve(message.result ?? {});
        }
        return;
      }
      void handleInspectorEvent(message.method, message.params ?? {});
    });
    socket.addEventListener("close", () => {
      for (const request of pending.values()) request.reject(new Error("The Node.js inspector disconnected."));
      pending.clear();
    });

    await command("Runtime.enable");
    await command("Debugger.enable");
  }

  function resetPauseState() {
    pausedFrames = [];
    scopesByReference.clear();
    objectsByReference.clear();
    nextReference = 0;
  }

  async function handleInspectorEvent(method, params) {
    if (method === "Runtime.executionContextCreated" && params.context?.auxData?.isDefault) {
      defaultExecutionContextId = params.context.id;
      return;
    }
    if (method === "Runtime.executionContextDestroyed" &&
        params.executionContextId === defaultExecutionContextId) {
      socket?.close();
      return;
    }
    if (method === "Debugger.breakpointResolved") {
      for (const [filePath, breakpoints] of breakpointsBySource) {
        for (const [line, breakpoint] of breakpoints) {
          if (breakpoint.breakpointId !== params.breakpointId) continue;
          breakpoint.locations = [...breakpoint.locations, params.location];
          emit("breakpoint", {
            reason: "changed",
            breakpoint: {
              id: breakpoint.breakpointId,
              verified: true,
              line: params.location.lineNumber + 1,
              source: { path: filePath }
            }
          });
          breakpoints.set(line, breakpoint);
        }
      }
      return;
    }
    if (method === "Debugger.paused") {
      pausedFrames = params.callFrames ?? [];
      scopesByReference.clear();
      objectsByReference.clear();
      nextReference = 0;
      if (!initialPauseSeen) {
        initialPauseSeen = true;
        resolveInitialPause(params);
        if ((params.hitBreakpoints ?? []).length === 0) return;
      }
      const frame = pausedFrames[0];
      const framePath = frame?.url.startsWith("file:") ? new URL(frame.url).pathname : "";
      const line = frame?.location.lineNumber ?? 0;
      const sourceLine = breakpointsBySource.get(framePath);
      const hitBreakpoint = (params.hitBreakpoints ?? []).length > 0 ||
        (sourceLine && [...sourceLine.values()].some((breakpoint) => breakpoint.locations.some((location) =>
          location.scriptId === frame?.location.scriptId && location.lineNumber === line
        )));
      emit("stopped", {
        reason: params.reason === "exception" ? "exception" : hitBreakpoint ? "breakpoint" : "pause",
        threadId: 1,
        allThreadsStopped: true,
        text: params.data?.description
      });
      return;
    }
    if (method === "Debugger.resumed") {
      resetPauseState();
      emit("continued", { threadId: 1, allThreadsContinued: true });
      return;
    }
    if (method === "Runtime.consoleAPICalled") {
      const output = (params.args ?? []).map((argument) =>
        argument.value !== undefined ? String(argument.value) : argument.description ?? argument.type
      ).join(" ");
      emit("output", { category: params.type === "error" ? "stderr" : "console", output: `${output}\n` });
      return;
    }
    if (method === "Runtime.exceptionThrown") {
      const description = params.exceptionDetails?.exception?.description ??
        params.exceptionDetails?.text ?? "Uncaught exception";
      emit("output", { category: "stderr", output: `${description}\n` });
    }
  }

  function response(request, body = {}, error) {
    return {
      seq: ++dapSequence,
      type: "response",
      request_seq: request.seq,
      command: request.command,
      success: !error,
      ...(error ? { message: error.message } : {}),
      body
    };
  }

  function sourcePathFromDap(source) {
    if (typeof source?.path !== "string" || !source.path) {
      throw new Error("A source path is required to set breakpoints.");
    }
    return source.path;
  }

  async function setBreakpoints(args) {
    const filePath = sourcePathFromDap(args.source);
    const previous = breakpointsBySource.get(filePath);
    if (previous) {
      await Promise.all([...previous.values()].map(({ breakpointId }) =>
        command("Debugger.removeBreakpoint", { breakpointId })
      ));
    }
    const next = new Map();
    const sourceUrl = pathToFileURL(filePath).href;
    const breakpoints = [];
    for (const requested of args.breakpoints ?? []) {
      const result = await command("Debugger.setBreakpointByUrl", {
        url: sourceUrl,
        lineNumber: Math.max(0, requested.line - 1),
        ...(requested.column ? { columnNumber: Math.max(0, requested.column - 1) } : {}),
        ...(requested.condition ? { condition: requested.condition } : {})
      });
      next.set(requested.line, { breakpointId: result.breakpointId, locations: result.locations ?? [] });
      const breakpoint = {
        id: result.breakpointId,
        verified: (result.locations ?? []).length > 0,
        line: (result.locations?.[0]?.lineNumber ?? requested.line - 1) + 1,
        column: (result.locations?.[0]?.columnNumber ?? requested.column ?? 1) + 1,
        source: args.source
      };
      breakpoints.push(breakpoint);
    }
    breakpointsBySource.set(filePath, next);
    return { breakpoints };
  }

  function variableFromRemote(name, remote) {
    const reference = remote.objectId ? ++nextReference : 0;
    if (reference) objectsByReference.set(reference, remote.objectId);
    return {
      name,
      value: remote.unserializableValue ?? remote.description ?? String(remote.value ?? remote.type),
      type: remote.subtype ?? remote.type,
      variablesReference: reference,
      ...(remote.description ? { evaluateName: name } : {})
    };
  }

  async function getVariables(reference) {
    const objectId = objectsByReference.get(reference);
    const scope = scopesByReference.get(reference);
    if (scope) {
      const result = await command("Runtime.getProperties", {
        objectId: scope.object.objectId,
        ownProperties: true,
        generatePreview: true
      });
      return {
        variables: (result.result ?? [])
          .filter((property) => property.value)
          .map((property) => variableFromRemote(property.name, property.value))
      };
    }
    if (!objectId) return { variables: [] };
    const result = await command("Runtime.getProperties", {
      objectId,
      ownProperties: true,
      generatePreview: true
    });
    return {
      variables: (result.result ?? [])
        .filter((property) => property.value)
        .map((property) => variableFromRemote(property.name, property.value))
    };
  }

  function getScopes(frameId) {
    const frame = pausedFrames[frameId];
    if (!frame) throw new Error("The selected stack frame is no longer available.");
    const scopes = (frame.scopeChain ?? []).map((scope) => {
      const variablesReference = ++nextReference;
      scopesByReference.set(variablesReference, scope);
      return {
        name: scope.type[0].toUpperCase() + scope.type.slice(1),
        presentationHint: scope.type === "local" ? "locals" : scope.type === "global" ? "globals" : undefined,
        variablesReference,
        expensive: scope.type === "global"
      };
    });
    return { scopes };
  }

  async function stackTrace() {
    return {
      stackFrames: pausedFrames.map((frame, index) => {
        let filePath;
        try {
          filePath = frame.url.startsWith("file:") ? decodeURIComponent(new URL(frame.url).pathname) : frame.url;
          if (/^\/[A-Za-z]:\//.test(filePath)) filePath = filePath.slice(1);
        } catch {
          filePath = frame.url;
        }
        return {
          id: index,
          name: frame.functionName || "(anonymous)",
          source: filePath ? { name: filePath.split(/[\\/]/).pop(), path: filePath } : undefined,
          line: frame.location.lineNumber + 1,
          column: frame.location.columnNumber + 1
        };
      }),
      totalFrames: pausedFrames.length
    };
  }

  async function evaluate(args) {
    const expression = args.expression;
    if (typeof expression !== "string" || !expression.trim()) {
      throw new Error("Enter an expression to evaluate.");
    }
    const frame = args.frameId === undefined ? undefined : pausedFrames[args.frameId];
    const result = frame
      ? await command("Debugger.evaluateOnCallFrame", {
        callFrameId: frame.callFrameId,
        expression,
        returnByValue: false,
        generatePreview: true
      })
      : await command("Runtime.evaluate", {
        expression,
        returnByValue: false,
        generatePreview: true
      });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    }
    return { result: variableFromRemote(expression, result.result) };
  }

  async function handleRequest(request) {
    if (!request || request.type !== "request" || !Number.isInteger(request.seq) || typeof request.command !== "string") {
      throw new Error("The debug adapter request is invalid.");
    }
    const args = request.arguments ?? {};
    switch (request.command) {
      case "initialize":
        return response(request, {
          supportsConfigurationDoneRequest: true,
          supportsConditionalBreakpoints: true,
          supportsEvaluateForHovers: true,
          supportsExceptionInfoRequest: false,
          supportsTerminateRequest: true
        });
      case "launch":
        emit("initialized");
        return response(request);
      case "setBreakpoints":
        return response(request, await setBreakpoints(args));
      case "configurationDone":
        await command("Runtime.runIfWaitingForDebugger");
        const startupPause = await initialPause;
        if ((startupPause.hitBreakpoints ?? []).length === 0) {
          await command("Debugger.resume");
        }
        return response(request);
      case "setExceptionBreakpoints":
        await command("Debugger.setPauseOnExceptions", {
          state: args.filters?.includes("all") ? "all" : args.filters?.includes("uncaught") ? "uncaught" : "none"
        });
        return response(request);
      case "threads":
        return response(request, { threads: [{ id: 1, name: "Node.js Main Thread" }] });
      case "stackTrace":
        return response(request, await stackTrace());
      case "scopes":
        return response(request, getScopes(args.frameId));
      case "variables":
        return response(request, await getVariables(args.variablesReference));
      case "evaluate":
        return response(request, await evaluate(args));
      case "continue":
        await command("Debugger.resume");
        return response(request, { allThreadsContinued: true });
      case "next":
        await command("Debugger.stepOver");
        return response(request);
      case "stepIn":
        await command("Debugger.stepInto");
        return response(request);
      case "stepOut":
        await command("Debugger.stepOut");
        return response(request);
      case "pause":
        await command("Debugger.pause");
        return response(request);
      case "disconnect":
        close();
        return response(request);
      case "terminate":
        close(true);
        return response(request);
      default:
        throw new Error(`Unsupported debug adapter request: ${request.command}`);
    }
  }

  function close(reportTermination = false) {
    if (closed) return;
    closed = true;
    reportTerminationOnExit = reportTermination;
    try { socket?.close(); } catch { /* the inspector may already be closed */ }
    if (child.exitCode === null && !child.killed) child.kill();
  }

  child.once("error", (error) => {
    emit("output", { category: "stderr", output: `${error.message}\n` });
  });
  child.once("exit", (exitCode) => {
    if (!closed || reportTerminationOnExit) {
      emit("terminated");
      onExit(exitCode);
    }
  });

  const ready = connect().catch((error) => {
    close();
    throw error;
  });

  return {
    ready,
    request: async (request) => {
      try {
        await ready;
        return await handleRequest(request);
      } catch (error) {
        return response(request, {}, error);
      }
    },
    close
  };
}

module.exports = { createNodeDebugAdapter };
