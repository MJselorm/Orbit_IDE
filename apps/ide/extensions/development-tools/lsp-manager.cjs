const { execFile, spawn } = require("node:child_process");
const { fileURLToPath, pathToFileURL } = require("node:url");
const path = require("node:path");
const { createLspTransport } = require("./lsp-transport.cjs");

const LANGUAGES = new Set(["typescript", "python"]);
const ALLOWED_METHODS = new Set([
  "textDocument/completion",
  "textDocument/hover",
  "textDocument/definition",
  "textDocument/references",
  "textDocument/rename",
  "textDocument/codeAction",
  "textDocument/formatting",
  "textDocument/signatureHelp"
]);
const MAX_STDERR_CHARS = 12_000;
const MAX_REQUEST_BYTES = 256 * 1024;
const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
const DEFAULT_START_TIMEOUT_MS = 15_000;
const DEFAULT_REQUEST_TIMEOUT_MS = 12_000;

function terminateLspProcessTree(child) {
  if (!child?.pid) {
    child?.kill();
    return Promise.resolve();
  }
  if (process.platform !== "win32") {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch (error) {
      if (error.code !== "ESRCH") return Promise.reject(error);
    }
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    execFile("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {
      windowsHide: true,
      timeout: 5000
    }, (error) => {
      if (!error || child.exitCode !== null || child.signalCode !== null) resolve();
      else reject(error);
    });
  });
}

function assertLanguage(language) {
  if (!LANGUAGES.has(language)) {
    throw new Error(`Unsupported language server: ${String(language)}.`);
  }
}

function validateServerConfig(config) {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new Error("No language server is configured for this language.");
  }
  if (typeof config.command !== "string" || !config.command.trim() || config.command.length > 2048 || config.command.includes("\0")) {
    throw new Error("Language server command must be a non-empty executable path.");
  }
  if (!Array.isArray(config.args) || config.args.length > 64 ||
      config.args.some((argument) => typeof argument !== "string" || argument.length > 4096 || argument.includes("\0"))) {
    throw new Error("Language server arguments must be an array of at most 64 strings.");
  }
  if (config.command.toLowerCase().endsWith(".cmd") || config.command.toLowerCase().endsWith(".bat")) {
    throw new Error("Batch scripts are not launched through a shell. Configure a direct executable and arguments instead.");
  }
  const initializationOptions = config.initializationOptions ?? {};
  if (!initializationOptions || typeof initializationOptions !== "object" || Array.isArray(initializationOptions) ||
      Buffer.byteLength(JSON.stringify(initializationOptions), "utf8") > 64 * 1024) {
    throw new Error("Language-server initialization options must be a JSON object under 64 KB.");
  }
  return {
    command: config.command,
    args: [...config.args],
    name: typeof config.name === "string" && config.name.length <= 100 ? config.name : config.command,
    initializationOptions
  };
}

function createServerEnvironment(source = process.env) {
  const allowed = new Set([
    "PATH", "PATHEXT", "SYSTEMROOT", "WINDIR", "COMSPEC",
    "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "TEMP", "TMP",
    "LANG", "LC_ALL", "JAVA_HOME", "JDK_HOME", "GOPATH", "GOROOT",
    "RUSTUP_HOME", "CARGO_HOME", "VIRTUAL_ENV"
  ]);
  return Object.fromEntries(
    Object.entries(source).filter(([name, value]) => allowed.has(name.toUpperCase()) && typeof value === "string")
  );
}

function createLspManager({
  getWorkspaceRoot,
  resolveServer,
  approveWorkspace,
  approveServerLaunch,
  spawnProcess = spawn,
  terminateProcess = terminateLspProcessTree,
  onEvent = () => {},
  startTimeoutMs = DEFAULT_START_TIMEOUT_MS,
  requestTimeoutMs = DEFAULT_REQUEST_TIMEOUT_MS
}) {
  if (typeof getWorkspaceRoot !== "function" ||
      typeof resolveServer !== "function" ||
      typeof approveWorkspace !== "function" ||
      typeof approveServerLaunch !== "function") {
    throw new TypeError("LSP manager requires workspace, configuration, and approval callbacks.");
  }

  const sessions = new Map();
  const statuses = new Map();
  const starting = new Map();
  const trustedWorkspaces = new Set();
  const documentsByUri = new Map();
  const documentsByHandle = new Map();
  let nextRequestId = 0;

  function workspaceKey(root) {
    const normalized = path.resolve(root);
    return process.platform === "win32" ? normalized.toLowerCase() : normalized;
  }

  function documentUriKey(uri) {
    try {
      const filePath = path.resolve(fileURLToPath(uri));
      return process.platform === "win32" ? filePath.toLowerCase() : filePath;
    } catch {
      return uri;
    }
  }

  function status(language) {
    return statuses.get(language) ?? { language, state: "stopped", message: "Language server is stopped." };
  }

  function setStatus(language, state, message, metadata = {}) {
    const next = {
      language,
      state,
      message: typeof message === "string" ? message.slice(0, 1000) : "",
      serverName: metadata.serverName,
      workspaceRoot: metadata.workspaceRoot
    };
    statuses.set(language, next);
    if (metadata.ownerId !== undefined) onEvent({ type: "status", ownerId: metadata.ownerId, status: next });
    else onEvent({ type: "status", status: next });
    return next;
  }

  function notify(session, method, params = {}) {
    if (session.closed || session.transport?.disposed) return false;
    session.transport.send({ jsonrpc: "2.0", method, params });
    return true;
  }

  function clearPending(session, record, error, result) {
    clearTimeout(record.timer);
    session.pending.delete(record.id);
    if (record.externalKey) session.pendingByExternalId.delete(record.externalKey);
    if (error) record.reject(error);
    else record.resolve(result);
  }

  function sendRequest(session, method, params, {
    externalId,
    ownerId,
    timeoutMs = requestTimeoutMs
  } = {}) {
    if (session.closed || session.transport?.disposed) {
      return Promise.reject(new Error("The language server is not running."));
    }

    const id = ++nextRequestId;
    const externalKey = externalId === undefined ? undefined : `${ownerId}:${externalId}`;
    return new Promise((resolve, reject) => {
      const record = { id, method, resolve, reject, externalKey, timer: undefined };
      record.timer = setTimeout(() => {
        clearPending(session, record, new Error(`Language server request timed out: ${method}.`));
        try {
          notify(session, "$/cancelRequest", { id });
        } catch (error) {
          onEvent({ type: "error", ownerId, language: session.language, message: error.message });
        }
      }, timeoutMs);
      session.pending.set(id, record);
      if (externalKey) session.pendingByExternalId.set(externalKey, record);
      try {
        session.transport.send({ jsonrpc: "2.0", id, method, params });
      } catch (error) {
        clearPending(session, record, error);
      }
    });
  }

  function respondToServerRequest(session, message) {
    let result = null;
    let error;
    if (message.method === "workspace/workspaceFolders") {
      result = [{ name: path.basename(session.root), uri: pathToFileURL(session.root).href }];
    } else if (message.method === "workspace/configuration") {
      result = Array.isArray(message.params?.items) ? message.params.items.map(() => ({})) : [];
    } else if (message.method === "workspace/applyEdit") {
      result = { applied: false, failureReason: "Orbit does not permit language servers to apply edits outside an editor action." };
    } else if (![
      "window/workDoneProgress/create",
      "client/registerCapability",
      "client/unregisterCapability",
      "window/showMessageRequest"
    ].includes(message.method)) {
      error = { code: -32601, message: `Unsupported client request: ${message.method}` };
    }

    session.transport.send({
      jsonrpc: "2.0",
      id: message.id,
      ...(error ? { error } : { result })
    });
  }

  function handleDiagnostics(session, params) {
    if (!params || typeof params.uri !== "string" || !Array.isArray(params.diagnostics)) return;
    const document = documentsByUri.get(documentUriKey(params.uri));
    if (!document || document.language !== session.language) return;
    if (Number.isInteger(params.version) && params.version < document.version) return;

    for (const ownerId of document.owners.values()) {
      onEvent({
        type: "diagnostics",
        ownerId,
        language: session.language,
        path: document.relativePath,
        uri: document.uri,
        version: Number.isInteger(params.version) ? params.version : document.version,
        diagnostics: params.diagnostics.slice(0, 2000)
      });
    }
  }

  function handleMessage(session, message) {
    if (Object.hasOwn(message, "id") && !message.method) {
      const pending = session.pending.get(message.id);
      if (!pending) return;
      if (message.error) {
        clearPending(session, pending, new Error(message.error.message || `Language server request failed: ${pending.method}.`));
      } else {
        clearPending(session, pending, undefined, message.result);
      }
      return;
    }
    if (Object.hasOwn(message, "id") && typeof message.method === "string") {
      respondToServerRequest(session, message);
      return;
    }
    if (message.method === "textDocument/publishDiagnostics") {
      handleDiagnostics(session, message.params);
    } else if (message.method === "window/logMessage" && typeof message.params?.message === "string") {
      onEvent({
        type: "log",
        ownerId: session.ownerId,
        language: session.language,
        message: message.params.message.slice(0, 2000)
      });
    } else if (message.method === "$/progress") {
      onEvent({
        type: "progress",
        ownerId: session.ownerId,
        language: session.language,
        value: message.params?.value
      });
    }
  }

  function rejectPending(session, error) {
    for (const pending of [...session.pending.values()]) clearPending(session, pending, error);
    session.pendingByExternalId.clear();
  }

  function failSession(session, error, exitInfo) {
    if (session.closed) return;
    session.closed = true;
    session.transport?.dispose();
    rejectPending(session, error);
    if (sessions.get(session.language) === session) sessions.delete(session.language);
    session.resolveExit?.(exitInfo);

    if (session.stopping) {
      setStatus(session.language, "stopped", "Language server stopped.", {
        serverName: session.config.name,
        workspaceRoot: session.root,
        ownerId: session.ownerId
      });
      return;
    }

    const detail = session.stderr.trim();
    const message = detail
      ? `${error.message} ${detail.slice(-1000)}`
      : error.message;
    setStatus(session.language, "error", message, {
      serverName: session.config.name,
      workspaceRoot: session.root,
      ownerId: session.ownerId
    });
  }

  function sendOpenDocument(session, document) {
    if (session.capabilities?.textDocumentSync === 0) return;
    notify(session, "textDocument/didOpen", {
      textDocument: {
        uri: document.uri,
        languageId: document.languageId,
        version: document.version,
        text: document.text
      }
    });
  }

  function syncOpenDocuments(session) {
    for (const document of documentsByUri.values()) {
      if (document.language === session.language) sendOpenDocument(session, document);
    }
  }

  function start(language, ownerId) {
    assertLanguage(language);
    const active = sessions.get(language);
    if (active && !active.closed && active.ready) {
      return Promise.resolve(status(language));
    }
    if (starting.has(language)) return starting.get(language);

    const operation = startServer(language, ownerId).finally(() => starting.delete(language));
    starting.set(language, operation);
    return operation;
  }

  async function startServer(language, ownerId) {
    const root = await getWorkspaceRoot();
    if (typeof root !== "string" || !root) throw new Error("Open a workspace before starting a language server.");
    const canonicalRoot = path.resolve(root);
    const rootKey = workspaceKey(canonicalRoot);

    setStatus(language, "checking", "Checking workspace trust and server configuration.", { ownerId });
    let config;
    try {
      config = validateServerConfig(await resolveServer(canonicalRoot, language));
    } catch (error) {
      setStatus(language, "error", error.message, { ownerId, workspaceRoot: canonicalRoot });
      throw error;
    }

    if (!trustedWorkspaces.has(rootKey)) {
      setStatus(language, "awaiting-trust", "Workspace trust is required before a language server can run.", {
        ownerId, workspaceRoot: canonicalRoot, serverName: config.name
      });
      const trusted = await approveWorkspace({ root: canonicalRoot, language, config, ownerId });
      if (!trusted) {
        return setStatus(language, "blocked", "Workspace trust was not granted; the language server was not started.", {
          ownerId, workspaceRoot: canonicalRoot, serverName: config.name
        });
      }
      trustedWorkspaces.add(rootKey);
    }

    setStatus(language, "awaiting-approval", "Waiting for approval to launch the language server.", {
      ownerId, workspaceRoot: canonicalRoot, serverName: config.name
    });
    const approved = await approveServerLaunch({ root: canonicalRoot, language, config, ownerId });
    if (!approved) {
      return setStatus(language, "blocked", "Language-server launch was not approved.", {
        ownerId, workspaceRoot: canonicalRoot, serverName: config.name
      });
    }

    setStatus(language, "starting", `Starting ${config.name}.`, {
      ownerId, workspaceRoot: canonicalRoot, serverName: config.name
    });
    let child;
    try {
      child = spawnProcess(config.command, config.args, {
        cwd: canonicalRoot,
        env: createServerEnvironment(),
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
        shell: false,
        detached: process.platform !== "win32"
      });
    } catch (error) {
      setStatus(language, "error", `Unable to launch ${config.name}: ${error.message}`, {
        ownerId, workspaceRoot: canonicalRoot, serverName: config.name
      });
      throw error;
    }

    let sessionResolveExit;
    const session = {
      language,
      root: canonicalRoot,
      rootUri: pathToFileURL(canonicalRoot).href,
      ownerId,
      config,
      child,
      transport: undefined,
      pending: new Map(),
      pendingByExternalId: new Map(),
      capabilities: {},
      stderr: "",
      ready: false,
      closed: false,
      stopping: false,
      exitPromise: new Promise((resolve) => { sessionResolveExit = resolve; }),
      resolveExit: undefined
    };
    session.resolveExit = (info) => sessionResolveExit(info);
    sessions.set(language, session);

    session.transport = createLspTransport({
      write: (data) => {
        if (session.closed || child.stdin.destroyed) throw new Error("Language server input is closed.");
        child.stdin.write(data);
      },
      onMessage: (message) => handleMessage(session, message),
      onError: (error) => failSession(session, error)
    });
    child.stdout.on("data", (data) => session.transport.accept(data));
    child.stderr.on("data", (data) => {
      session.stderr = `${session.stderr}${data.toString("utf8")}`.slice(-MAX_STDERR_CHARS);
    });
    child.stdin.on("error", (error) => failSession(session, new Error(`Language server input failed: ${error.message}`)));
    child.once("error", (error) => failSession(session, new Error(`Unable to launch ${config.name}: ${error.message}`)));
    child.once("exit", (code, signal) => {
      const exitInfo = { code, signal };
      failSession(session, new Error(`${config.name} exited${code === null ? "" : ` with code ${code}`}${signal ? ` (${signal})` : ""}.`), exitInfo);
    });

    try {
      await new Promise((resolve, reject) => {
        if (child.pid) { resolve(); return; }
        const timer = setTimeout(() => reject(new Error(`Timed out launching ${config.name}.`)), startTimeoutMs);
        child.once("spawn", () => { clearTimeout(timer); resolve(); });
        child.once("error", (error) => { clearTimeout(timer); reject(error); });
      });
      const initialized = await sendRequest(session, "initialize", {
        processId: process.pid,
        clientInfo: { name: "Orbit", version: "0.1.0" },
        rootUri: session.rootUri,
        rootPath: canonicalRoot,
        workspaceFolders: [{ uri: session.rootUri, name: path.basename(canonicalRoot) }],
        initializationOptions: config.initializationOptions,
        capabilities: {
          general: { positionEncodings: ["utf-16"] },
          textDocument: {
            synchronization: { dynamicRegistration: false, willSave: false, willSaveWaitUntil: false, didSave: true },
            completion: { completionItem: { snippetSupport: true, documentationFormat: ["markdown", "plaintext"], insertReplaceSupport: true } },
            hover: { contentFormat: ["markdown", "plaintext"] },
            definition: { linkSupport: true },
            references: {},
            rename: { prepareSupport: true },
            codeAction: { codeActionLiteralSupport: { codeActionKind: { valueSet: ["", "quickfix", "refactor", "source"] } } },
            formatting: {},
            signatureHelp: { signatureInformation: { documentationFormat: ["markdown", "plaintext"], parameterInformation: { labelOffsetSupport: true } } },
            publishDiagnostics: { relatedInformation: true, versionSupport: true }
          },
          workspace: { workspaceFolders: true, configuration: true }
        },
        trace: "off"
      }, { timeoutMs: startTimeoutMs });

      if (!initialized || typeof initialized !== "object" || !initialized.capabilities) {
        throw new Error(`${config.name} returned an invalid initialize response.`);
      }
      session.capabilities = initialized.capabilities;
      session.serverInfo = initialized.serverInfo;
      notify(session, "initialized", {});
      session.ready = true;
      syncOpenDocuments(session);
      return setStatus(language, "ready", `${config.name} is ready.`, {
        ownerId, workspaceRoot: canonicalRoot, serverName: config.name
      });
    } catch (error) {
      if (!session.closed) {
        session.stopping = true;
        try { await terminateProcess(child); } catch { /* the process may already have exited */ }
        failSession(session, error);
      }
      setStatus(language, "error", error.message, {
        ownerId, workspaceRoot: canonicalRoot, serverName: config.name
      });
      throw error;
    }
  }

  function capabilitySupports(session, method) {
    const caps = session.capabilities ?? {};
    const keyByMethod = {
      "textDocument/completion": "completionProvider",
      "textDocument/hover": "hoverProvider",
      "textDocument/definition": "definitionProvider",
      "textDocument/references": "referencesProvider",
      "textDocument/rename": "renameProvider",
      "textDocument/codeAction": "codeActionProvider",
      "textDocument/formatting": "documentFormattingProvider",
      "textDocument/signatureHelp": "signatureHelpProvider"
    };
    const capability = caps[keyByMethod[method]];
    return capability === true || Boolean(capability && typeof capability === "object");
  }

  function openDocument({ handle, ownerId, language, relativePath, uri, languageId, text }) {
    assertLanguage(language);
    if (typeof handle !== "string" || handle.length < 8 || handle.length > 128 ||
        typeof relativePath !== "string" || !relativePath ||
        typeof uri !== "string" || !uri.startsWith("file:") ||
        typeof languageId !== "string" || typeof text !== "string" ||
        Buffer.byteLength(text, "utf8") > MAX_DOCUMENT_BYTES) {
      throw new Error("Invalid language-server document registration.");
    }
    const previousDocument = documentsByHandle.get(handle);
    if (previousDocument && previousDocument.owners.get(handle) !== ownerId) {
      throw new Error("The language-server document handle belongs to another renderer.");
    }
    if (previousDocument) closeDocument(handle, ownerId);

    const uriKey = documentUriKey(uri);
    let document = documentsByUri.get(uriKey);
    if (document && (document.language !== language || document.relativePath !== relativePath)) {
      throw new Error("A language-server document URI is already registered to another file.");
    }
    if (!document) {
      document = { uri, relativePath, language, languageId, text, version: 1, handles: new Set(), owners: new Map() };
      documentsByUri.set(uriKey, document);
    } else if (document.text !== text) {
      updateDocumentText(document, text);
    }
    document.handles.add(handle);
    document.owners.set(handle, ownerId);
    documentsByHandle.set(handle, document);

    const session = sessions.get(language);
    if (session?.ready && document.handles.size === 1) sendOpenDocument(session, document);
    return { uri, version: document.version };
  }

  function updateDocumentText(document, text) {
    if (Buffer.byteLength(text, "utf8") > MAX_DOCUMENT_BYTES) {
      throw new Error("The document is too large to synchronize with a language server.");
    }
    if (document.text === text) return;
    const previousText = document.text;
    document.text = text;
    document.version += 1;
    const session = sessions.get(document.language);
    if (!session?.ready || session.closed) return;

    const sync = session.capabilities.textDocumentSync;
    const changeKind = typeof sync === "number" ? sync : sync?.change;
    if (changeKind === 0 || changeKind === undefined) return;

    const contentChange = changeKind === 1
      ? { text }
      : createIncrementalChange(previousText, text);
    notify(session, "textDocument/didChange", {
      textDocument: { uri: document.uri, version: document.version },
      contentChanges: [contentChange]
    });
  }

  function changeDocument(handle, ownerId, text) {
    if (typeof text !== "string") throw new Error("Language-server document content must be text.");
    const document = documentsByHandle.get(handle);
    if (!document) throw new Error("The language-server document is no longer open.");
    if (document.owners.get(handle) !== ownerId) {
      throw new Error("The language-server document is not owned by this renderer.");
    }
    updateDocumentText(document, text);
    return { uri: document.uri, version: document.version };
  }

  function saveDocument(handle, ownerId) {
    const document = documentsByHandle.get(handle);
    if (!document) throw new Error("The language-server document is no longer open.");
    if (document.owners.get(handle) !== ownerId) {
      throw new Error("The language-server document is not owned by this renderer.");
    }
    return saveOpenDocument(document);
  }

  function saveOpenDocument(document) {
    const session = sessions.get(document.language);
    if (session?.ready && !session.closed && session.capabilities.textDocumentSync?.save) {
      const includeText = session.capabilities.textDocumentSync.save.includeText === true;
      notify(session, "textDocument/didSave", {
        textDocument: { uri: document.uri },
        ...(includeText ? { text: document.text } : {})
      });
    }
    return { uri: document.uri };
  }

  function saveDocumentsForPath(relativePath, text) {
    const normalize = (value) => process.platform === "win32"
      ? value.replaceAll("\\", "/").toLowerCase()
      : value.replaceAll("\\", "/");
    const key = normalize(relativePath);
    let saved = 0;
    for (const document of documentsByUri.values()) {
      if (normalize(document.relativePath) !== key) continue;
      if (typeof text === "string") updateDocumentText(document, text);
      saveOpenDocument(document);
      saved += 1;
    }
    return saved;
  }

  function closeDocument(handle, ownerId) {
    const document = documentsByHandle.get(handle);
    if (!document) return false;
    if (ownerId !== undefined && document.owners.get(handle) !== ownerId) {
      throw new Error("The language-server document is not owned by this renderer.");
    }
    documentsByHandle.delete(handle);
    document.handles.delete(handle);
    document.owners.delete(handle);
    if (document.handles.size > 0) return true;

    const session = sessions.get(document.language);
    if (session?.ready && !session.closed && session.capabilities.textDocumentSync !== 0) {
      notify(session, "textDocument/didClose", { textDocument: { uri: document.uri } });
    }
    documentsByUri.delete(documentUriKey(document.uri));
    return true;
  }

  function request({ handle, ownerId, language, requestId, method, params }) {
    if (!ALLOWED_METHODS.has(method)) throw new Error(`Unsupported language-server request: ${String(method)}.`);
    if (typeof requestId !== "string" || requestId.length < 8 || requestId.length > 128) {
      throw new Error("A valid language-server request ID is required.");
    }
    const document = documentsByHandle.get(handle);
    if (!document || document.owners.get(handle) !== ownerId) {
      throw new Error("The language-server document is not owned by this renderer.");
    }
    if (language !== undefined && document.language !== language) {
      throw new Error("The language-server request language does not match the document.");
    }
    const session = sessions.get(document.language);
    if (!session?.ready || session.closed) throw new Error(`${document.language} language server is not ready.`);
    if (!capabilitySupports(session, method)) {
      throw new Error(`${session.config.name} does not provide ${method}.`);
    }
    if (!params || typeof params !== "object" || Array.isArray(params)) {
      throw new Error("Language-server request parameters must be an object.");
    }
    const serialized = JSON.stringify(params);
    if (Buffer.byteLength(serialized, "utf8") > MAX_REQUEST_BYTES) {
      throw new Error("Language-server request exceeds the size limit.");
    }
    const requestParams = {
      ...params,
      textDocument: { ...params.textDocument, uri: document.uri }
    };
    return sendRequest(session, method, requestParams, { externalId: requestId, ownerId });
  }

  function cancelRequest(ownerId, requestId) {
    if (typeof requestId !== "string") return false;
    const externalKey = `${ownerId}:${requestId}`;
    for (const session of sessions.values()) {
      const pending = session.pendingByExternalId.get(externalKey);
      if (!pending) continue;
      try { notify(session, "$/cancelRequest", { id: pending.id }); } catch { /* process teardown will reject the request */ }
      clearPending(session, pending, Object.assign(new Error("Language-server request cancelled."), { name: "AbortError" }));
      return true;
    }
    return false;
  }

  async function stop(language, ownerId) {
    assertLanguage(language);
    const session = sessions.get(language);
    if (!session || session.closed) {
      return setStatus(language, "stopped", "Language server is stopped.", { ownerId });
    }
    session.stopping = true;
    setStatus(language, "stopping", `Stopping ${session.config.name}.`, {
      ownerId: ownerId ?? session.ownerId,
      workspaceRoot: session.root,
      serverName: session.config.name
    });

    if (session.ready && !session.closed) {
      try { await sendRequest(session, "shutdown", null, { timeoutMs: Math.min(requestTimeoutMs, 1500) }); } catch { /* continue shutdown after server failure */ }
      try { notify(session, "exit", {}); } catch { /* process may already be closing */ }
    }
    if (!session.closed) {
      await Promise.race([
        session.exitPromise,
        new Promise((resolve) => setTimeout(resolve, 1200))
      ]);
    }
    if (!session.closed) {
      try { await terminateProcess(session.child); } catch { /* process may have exited */ }
      await Promise.race([
        session.exitPromise,
        new Promise((resolve) => setTimeout(resolve, 1000))
      ]);
    }
    if (!session.closed) {
      failSession(session, new Error("Language server stopped by Orbit."));
    }
    return status(language);
  }

  async function restart(language, ownerId) {
    await stop(language, ownerId);
    return start(language, ownerId);
  }

  async function stopAll({ clearWorkspace = false } = {}) {
    await Promise.all([...sessions.keys()].map((language) => stop(language)));
    if (clearWorkspace) {
      documentsByUri.clear();
      documentsByHandle.clear();
      trustedWorkspaces.clear();
      for (const language of LANGUAGES) {
        statuses.set(language, { language, state: "stopped", message: "Language server is stopped." });
      }
    }
  }

  return {
    start,
    restart,
    stop,
    stopAll,
    status,
    statuses: () => [...LANGUAGES].map(status),
    openDocument,
    changeDocument,
    saveDocument,
    saveDocumentsForPath,
    closeDocument,
    request,
    cancelRequest
  };
}

function createIncrementalChange(previousText, nextText) {
  let prefix = 0;
  const sharedLength = Math.min(previousText.length, nextText.length);
  while (prefix < sharedLength && previousText[prefix] === nextText[prefix]) prefix += 1;
  if (prefix > 0 && isLowSurrogate(previousText.charCodeAt(prefix)) && isHighSurrogate(previousText.charCodeAt(prefix - 1))) {
    prefix -= 1;
  }
  if (prefix > 0 && previousText[prefix - 1] === "\r" && previousText[prefix] === "\n") prefix -= 1;

  let suffix = 0;
  while (
    suffix < previousText.length - prefix &&
    suffix < nextText.length - prefix &&
    previousText[previousText.length - suffix - 1] === nextText[nextText.length - suffix - 1]
  ) suffix += 1;
  const oldEnd = previousText.length - suffix;
  const newEnd = nextText.length - suffix;
  if (oldEnd > prefix && isLowSurrogate(previousText.charCodeAt(oldEnd)) && isHighSurrogate(previousText.charCodeAt(oldEnd - 1))) {
    suffix -= 1;
  }
  if (suffix > 0 && previousText[oldEnd - 1] === "\r" && previousText[oldEnd] === "\n") suffix -= 1;

  const range = {
    start: offsetToPosition(previousText, prefix),
    end: offsetToPosition(previousText, previousText.length - suffix)
  };
  return {
    range,
    rangeLength: previousText.length - suffix - prefix,
    text: nextText.slice(prefix, nextText.length - suffix)
  };
}

function isHighSurrogate(value) {
  return value >= 0xD800 && value <= 0xDBFF;
}

function isLowSurrogate(value) {
  return value >= 0xDC00 && value <= 0xDFFF;
}

function offsetToPosition(text, offset) {
  let line = 0;
  let character = 0;
  for (let index = 0; index < offset; index += 1) {
    if (text[index] === "\r") {
      if (text[index + 1] === "\n") index += 1;
      line += 1;
      character = 0;
    } else if (text[index] === "\n") {
      line += 1;
      character = 0;
    } else {
      character += 1;
    }
  }
  return { line, character };
}

module.exports = {
  ALLOWED_METHODS,
  createIncrementalChange,
  createLspManager,
  createServerEnvironment,
  terminateLspProcessTree,
  validateServerConfig
};
