const { app, BrowserWindow, clipboard, dialog, ipcMain, safeStorage, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs/promises");
const os = require("node:os");
const { execFile, spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { fileURLToPath, pathToFileURL } = require("node:url");
const { createUntrustedChildEnvironment } = require("./child-environment.cjs");
const { createWorkspaceFiles } = require("./workspace-files.cjs");
const { disposeTerminalSession } = require("./terminal-lifecycle.cjs");
const { createGitIntegration } = require("./git-integration.cjs");
const { createNodeDebugAdapter } = require("./node-debug-adapter.cjs");
const { createAIService } = require("./ai-service.cjs");
const { createBuiltinProviders } = require("./ai-providers.cjs");
const { createAgentServiceClient } = require("./agent-service.cjs");
const { initializeProjectTemplate, listProjectTemplates } = require("./project-templates.cjs");
const { discoverExtensions, installExtension, removeExtension } = require("./extension-system.cjs");
const { appendDiagnostic, readDiagnostics } = require("./diagnostic-log.cjs");
const { appendProjectMemory, clearProjectMemory, readProjectMemory } = require("./project-memory.cjs");
const { listWorkspaceProfiles, readProjectConfig, writeProjectConfig } = require("./workspace-config.cjs");
const { classifyCommand, validateCommandDisclosure } = require("./command-policy.cjs");
const { readWorkspaceState, updateWorkspaceState } = require("./workspace-state.cjs");
const {
  authenticateWithEmail,
  requireAuthenticatedSession: assertAuthenticatedSession,
  resendEmailVerificationCode,
  restoreSession,
  verifyEmailWithCode
} = require("./src/services/auth-workflows.cjs");
const {
  importCatalog,
  readCatalog,
  sanitizeCatalogForRenderer,
  writeCatalog
} = require("./practical-catalog.cjs");
const { evaluatePython } = require("./practical-evaluator.cjs");
const {
  buildPerformanceReport,
  generateFeedback,
  readAttempts,
  recordAttempt
} = require("./practical-attempts.cjs");
const { isAppRendererUrl, isSafeExternalUrl } = require("./renderer-navigation.cjs");
const { createRendererServer } = require("./renderer-server.cjs");
const { createLspManager } = require("./lsp-manager.cjs");
const { resolveLanguageServer } = require("./lsp-config.cjs");
const { createNotebookKernelManager } = require("./notebook-kernel.cjs");
const pty = require("node-pty");

try {
  process.loadEnvFile(path.resolve(__dirname, "..", "..", "..", "..", ".env"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
for (const name of [
  "BETTER_AUTH_SECRET",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GITHUB_CLIENT_ID",
  "GITHUB_CLIENT_SECRET",
  "SMTP_URL",
  "SMTP_FROM"
]) {
  delete process.env[name];
}
const openRouterApiKey = process.env.OPENROUTER_API_KEY?.trim();
// Keep the key out of process.env so terminals and launched programs do not inherit it.
delete process.env.OPENROUTER_API_KEY;
const aiEnvironment = openRouterApiKey ? { OPENROUTER_API_KEY: openRouterApiKey } : {};
const diagnosticDirectory = path.join(app.getPath("userData"), "diagnostics");
const projectMemoryDirectory = path.join(app.getPath("userData"), "project-memory");
let productionRendererServer = null;
let productionRendererUrl = null;

function recordFatalProcessError(event, payload) {
  const terminate = () => app.exit(1);
  void appendDiagnostic(diagnosticDirectory, event, payload).then(terminate, terminate);
}

process.once("uncaughtException", (error) => {
  recordFatalProcessError("main-process-uncaught-exception", {
    name: error?.name,
    message: error?.message,
    stack: error?.stack
  });
});
process.once("unhandledRejection", (reason) => {
  recordFatalProcessError("main-process-unhandled-rejection", { reason });
});

function sanitizeAuthUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    email: user.email,
    emailVerified: user.emailVerified,
    name: user.name,
    image: user.image ?? null
  };
}

const authBaseUrl = process.env.BETTER_AUTH_URL?.trim();
let authClient = null;
if (authBaseUrl) {
  const { createAuthClient } = require("better-auth/client");
  const { emailOTPClient } = require("better-auth/client/plugins");
  const { electronClient } = require("@better-auth/electron/client");
  const { storage } = require("@better-auth/electron/storage");
  authClient = createAuthClient({
    baseURL: authBaseUrl,
    plugins: [
      electronClient({
        signInURL: new URL("/sign-in", authBaseUrl),
        protocol: { scheme: "com.mjselorm.orbit" },
        storage: storage(),
        sanitizeUser: sanitizeAuthUser
      }),
      emailOTPClient()
    ]
  });
  authClient.setupMain({
    getWindow: () => BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null
  });
}

const ALLOWED_WINDOW_ACTIONS = new Set(["minimize", "toggle-maximize", "close"]);
const workspaceFiles = createWorkspaceFiles();
const lspManager = createLspManager({
  getWorkspaceRoot: () => workspaceFiles.getRootOrNull(),
  resolveServer: resolveLanguageServer,
  approveWorkspace: async ({ root, language, config, ownerId }) => {
    const win = BrowserWindow.getAllWindows().find((candidate) =>
      !candidate.isDestroyed() && candidate.webContents.id === ownerId
    );
    if (!win) return false;
    const approval = await dialog.showMessageBox(win, {
      type: "warning",
      title: "Trust Workspace for Language Server",
      message: `Allow ${config.name} to inspect and analyze files in this workspace?`,
      detail: `${root}\nLanguage: ${language}`,
      buttons: ["Cancel", "Trust Workspace"],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    });
    return approval.response === 1;
  },
  approveServerLaunch: async ({ root, language, config, ownerId }) => {
    const win = BrowserWindow.getAllWindows().find((candidate) =>
      !candidate.isDestroyed() && candidate.webContents.id === ownerId
    );
    if (!win) return false;
    const command = [config.command, ...config.args].join(" ");
    const approval = await dialog.showMessageBox(win, {
      type: "warning",
      title: "Approve Language Server Launch",
      message: `Launch ${config.name}?`,
      detail: `Workspace: ${root}\nLanguage: ${language}\nCommand: ${command}`,
      buttons: ["Cancel", "Launch"],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    });
    return approval.response === 1;
  },
  onEvent: (event) => {
    if (!Number.isInteger(event.ownerId)) return;
    const win = BrowserWindow.getAllWindows().find((candidate) =>
      !candidate.isDestroyed() && candidate.webContents.id === event.ownerId
    );
    if (!win || win.webContents.isDestroyed()) return;
    const { ownerId, ...payload } = event;
    win.webContents.send("orbit:lsp-event", payload.type === "diagnostics"
      ? { ...payload, relativePath: payload.path }
      : payload);
  }
});
const gitIntegration = createGitIntegration(() => workspaceFiles.getRootOrNull());
const approvedCloseWindows = new WeakSet();
const MAX_RECENT_WORKSPACES = 12;
const terminalSessions = new Map();
const standaloneFiles = new Map();
const executionProcesses = new Map();
const notebookKernels = createNotebookKernelManager();
const agentCommandProcesses = new Map();
const debugSessions = new Map();
const agentEventStreams = new Map();
const AGENT_MODEL_IDS = new Set([
  "meta/muse-ember-1.1:free",
  "nvidia/nemotron-3.5-super-vl:free"
]);
const AGENT_WORKFLOW_IDS = new Set([
  "explore", "plan", "requirements", "implement", "investigate", "test", "review", "document"
]);
let aiServicePromise;
let agentServiceClient;

function getAIService() {
  if (!aiServicePromise) {
    const aiService = createAIService({
      storagePath: path.join(app.getPath("userData"), "ai-state.json"),
      safeStorage,
      environment: aiEnvironment
    });
    aiServicePromise = aiService.initialize().then(() => {
      for (const provider of createBuiltinProviders()) aiService.registerProvider(provider);
      return aiService;
    });
  }
  return aiServicePromise;
}

function getAgentServiceClient() {
  if (!agentServiceClient) {
    const projectRoot = path.resolve(__dirname, "..", "..", "..", "..");
    const serviceDirectory = path.join(projectRoot, "apps", "ai-service");
    agentServiceClient = createAgentServiceClient({
      serviceDirectory,
      databasePath: path.join(app.getPath("userData"), "agent-service.sqlite3")
    });
  }
  return agentServiceClient;
}

function assertAgentUUID(value, name) {
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new Error(`A valid ${name} is required.`);
  }
}

function assertAgentModel(modelId) {
  if (typeof modelId !== "string" || !AGENT_MODEL_IDS.has(modelId)) {
    throw new Error("Choose a supported OpenRouter model.");
  }
}

async function getAgentCredential() {
  return (await getAIService()).getProviderCredential("openrouter");
}

async function getAgentWorkspaceId() {
  const root = workspaceFiles.getRootOrNull();
  if (!root) throw new Error("Open a workspace before using agent tasks.");
  const key = process.platform === "win32" ? path.resolve(root).toLowerCase() : path.resolve(root);
  let workspaceId;
  await updateWorkspaceState(workspaceStatePath(), (state) => {
    const existing = state.workspaceIds[key];
    if (typeof existing === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$/i.test(existing)) {
      workspaceId = existing;
      return state;
    }
    workspaceId = randomUUID();
    return { ...state, workspaceIds: { ...state.workspaceIds, [key]: workspaceId } };
  });
  return workspaceId;
}

async function requestAgentTask(route, options) {
  return getAgentServiceClient().request(route, options);
}

async function getCurrentWorkspaceTask(taskId) {
  assertAgentUUID(taskId, "task ID");
  const workspaceId = await getAgentWorkspaceId();
  const task = await requestAgentTask(`/tasks/${encodeURIComponent(taskId)}`);
  if (task.workspace_id !== workspaceId) {
    throw new Error("The task does not belong to the currently open workspace.");
  }
  return task;
}

async function getCurrentWorkspaceAction(taskId, actionId) {
  assertAgentUUID(actionId, "action ID");
  const task = await getCurrentWorkspaceTask(taskId);
  const action = task.actions?.find((item) => item.id === actionId);
  if (!action) throw new Error("The agent action was not found in the current workspace.");
  return action;
}

function agentActionRoute(taskId, actionId, suffix) {
  return `/tasks/${encodeURIComponent(taskId)}/actions/${encodeURIComponent(actionId)}${suffix}`;
}

function packageInvocation(command) {
  const match = /^(npm|pnpm|yarn)\s+(?:run\s+([A-Za-z0-9_:.-]+)|(test|build|start|serve))$/i.exec(command);
  if (match) return { name: match[2] || match[3] };
  if (/^(npm|pnpm|yarn)\b/i.test(command)) {
    throw new Error("Package commands must invoke exactly one named script so its contents can be verified.");
  }
  return null;
}

async function getAgentCommandReview(taskId, actionId) {
  const action = await getCurrentWorkspaceAction(taskId, actionId);
  if (action.kind !== "command" || !action.payload || typeof action.payload !== "object") {
    throw new Error("This action is not a command proposal.");
  }
  const { command, cwd, reason, script_contents: proposedContents } = action.payload;
  if (typeof command !== "string" || typeof cwd !== "string" || typeof reason !== "string") {
    throw new Error("The proposed command is incomplete.");
  }
  validateCommandDisclosure(command);
  await workspaceFiles.resolveDirectory(cwd);
  const invocation = packageInvocation(command);
  let script = null;
  if (invocation) {
    const packagePath = cwd ? `${cwd}/package.json` : "package.json";
    let packageData;
    try {
      packageData = JSON.parse(await workspaceFiles.readFile(packagePath));
    } catch (error) {
      throw new Error(`Cannot verify ${packagePath}: ${error.message}`);
    }
    const contents = packageData?.scripts?.[invocation.name];
    if (typeof contents !== "string" || contents !== proposedContents) {
      throw new Error(`The proposed contents for package script "${invocation.name}" do not match ${packagePath}.`);
    }
    script = { path: packagePath, name: invocation.name, contents };
  }
  return {
    command,
    cwd,
    reason,
    classifications: classifyCommand(command),
    script
  };
}

async function reportAgentActionResult(taskId, actionId, result) {
  const providerCredential = await getAgentCredential();
  return requestAgentTask(agentActionRoute(taskId, actionId, "/result"), {
    method: "POST",
    body: { ...result, provider_credential: providerCredential }
  });
}

function appendCommandOutput(run, stream, chunk) {
  const remaining = 100_000 - run[stream].length;
  if (remaining <= 0) return;
  const data = chunk.toString("utf8").slice(0, remaining);
  run[stream] += data;
  if (!run.sender.isDestroyed()) {
    run.sender.send("orbit:agent-command-event", {
      executionId: run.executionId,
      taskId: run.taskId,
      actionId: run.actionId,
      type: "data",
      stream,
      data
    });
  }
}

async function finishAgentCommand(run, exitCode, error) {
  if (run.finished) return;
  run.finished = true;
  clearTimeout(run.timeout);
  agentCommandProcesses.delete(run.executionId);
  const status = run.cancelRequested
    ? "CANCELLED"
    : error || exitCode !== 0 ? "FAILED" : "SUCCEEDED";
  try {
    await reportAgentActionResult(run.taskId, run.actionId, {
      status,
      exit_code: exitCode,
      stdout: run.stdout,
      stderr: run.stderr,
      detail: error ? error.message : run.timedOut ? "The command exceeded the 10-minute execution limit." : ""
    });
    if (!run.sender.isDestroyed()) {
      run.sender.send("orbit:agent-command-event", {
        executionId: run.executionId,
        taskId: run.taskId,
        actionId: run.actionId,
        type: "exit",
        status,
        exitCode
      });
    }
  } catch (reportError) {
    if (!run.sender.isDestroyed()) {
      run.sender.send("orbit:agent-command-event", {
        executionId: run.executionId,
        taskId: run.taskId,
        actionId: run.actionId,
        type: "error",
        data: `Command finished, but its result could not be saved: ${reportError.message}`
      });
    }
  }
}

async function killAgentCommand(run) {
  run.cancelRequested = true;
  if (process.platform === "win32" && Number.isInteger(run.child.pid)) {
    await new Promise((resolve) => execFile(
      "taskkill.exe",
      ["/PID", String(run.child.pid), "/T", "/F"],
      () => resolve()
    ));
  } else {
    run.child.kill("SIGTERM");
  }
}

const RUNTIMES = process.platform === "win32"
  ? [{ id: "python", commands: ["python", "py"] }, { id: "node", commands: ["node"] }, { id: "npm", commands: ["npm"] }, { id: "tsc", commands: ["tsc"] }, { id: "java", commands: ["java"] }, { id: "javac", commands: ["javac"] }, { id: "gcc", commands: ["gcc"] }, { id: "g++", commands: ["g++"] }, { id: "clang", commands: ["clang"] }, { id: "clang++", commands: ["clang++"] }]
  : [{ id: "python", commands: ["python3", "python"] }, { id: "node", commands: ["node"] }, { id: "npm", commands: ["npm"] }, { id: "tsc", commands: ["tsc"] }, { id: "java", commands: ["java"] }, { id: "javac", commands: ["javac"] }, { id: "gcc", commands: ["gcc"] }, { id: "g++", commands: ["g++"] }, { id: "clang", commands: ["clang"] }, { id: "clang++", commands: ["clang++"] }];

function commandExists(command) {
  return new Promise((resolve) => execFile(process.platform === "win32" ? "where.exe" : "which", [command], (error) => resolve(!error)));
}

async function installedRuntimes() {
  const entries = await Promise.all(RUNTIMES.map(async ({ id, commands }) => {
    for (const command of commands) if (await commandExists(command)) return [id, command];
    return [id, null];
  }));
  return Object.fromEntries(entries);
}

async function projectExecutable(root, names) {
  const suffix = process.platform === "win32" ? ".cmd" : "";
  for (const name of names) {
    const candidate = path.join(root, "node_modules", ".bin", `${name}${suffix}`);
    try { await fs.access(candidate); return candidate; } catch { /* try next runner */ }
  }
  return null;
}

function stopExecution(id) {
  const run = executionProcesses.get(id);
  if (!run) return;
  run.stopped = true;
  try {
    if (process.platform === "win32" && run.child?.pid) {
      spawn("taskkill", ["/pid", String(run.child.pid), "/T", "/F"], { windowsHide: true }).unref();
    } else {
      run.child?.kill("SIGTERM");
    }
  } catch { /* already stopped */ }
}

function stopAllExecutions() {
  for (const id of [...executionProcesses.keys()]) stopExecution(id);
}

function closeDebugSession(id) {
  const session = debugSessions.get(id);
  if (!session) return;
  debugSessions.delete(id);
  try { session.adapter.close(); } catch { /* already stopped */ }
}

function closeAllDebugSessions() {
  for (const id of [...debugSessions.keys()]) closeDebugSession(id);
}

function emitExecution(sender, channel, payload) {
  if (!sender.isDestroyed()) sender.send(channel, payload);
}

async function startExecution(event, relativePath, externalToken) {
  const externalFile = externalToken ? standaloneFiles.get(externalToken) : null;
  if (externalToken && (!externalFile || externalFile.ownerId !== event.sender.id)) {
    throw new Error("The standalone file is unavailable.");
  }
  const sourcePath = externalFile
    ? externalFile.path
    : await workspaceFiles.resolveFile(relativePath);
  const cwd = externalFile ? path.dirname(sourcePath) : workspaceFiles.getRoot();
  const extension = path.extname(sourcePath).toLowerCase();
  const runtimes = await installedRuntimes();
  const id = `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const run = { child: null, stopped: false, tempDir: null, ownerId: event.sender.id };
  executionProcesses.set(id, run);
  const unavailable = (message) => { executionProcesses.delete(id); throw new Error(message); };
  let steps;
  if (extension === ".py") {
    if (!runtimes.python) unavailable("Python was not found on PATH.");
    steps = [{ command: runtimes.python, args: runtimes.python === "py" ? ["-3", sourcePath] : [sourcePath] }];
  } else if ([".js", ".mjs", ".cjs"].includes(extension)) {
    if (!runtimes.node) unavailable("Node.js was not found on PATH.");
    steps = [{ command: runtimes.node, args: [sourcePath] }];
  } else if ([".ts", ".tsx"].includes(extension)) {
    if (!runtimes.node) unavailable("Node.js is required to run TypeScript files.");
    const runner = await projectExecutable(cwd, ["tsx", "ts-node"]);
    if (!runner) unavailable("Install tsx or ts-node in this project to run TypeScript files.");
    steps = [{ command: runner, args: [sourcePath] }];
  } else if (extension === ".java") {
    if (!runtimes.javac || !runtimes.java) unavailable("A Java JDK (java and javac) was not found on PATH.");
    const className = path.basename(sourcePath, ".java");
    steps = [{ command: runtimes.javac, args: [sourcePath] }, { command: runtimes.java, args: ["-cp", path.dirname(sourcePath), className] }];
  } else if ([".c", ".cc", ".cpp", ".cxx"].includes(extension)) {
    const compiler = extension === ".c" ? (runtimes.gcc || runtimes.clang) : (runtimes["g++"] || runtimes["clang++"]);
    if (!compiler) unavailable(`No ${extension === ".c" ? "C" : "C++"} compiler was found on PATH.`);
    run.tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "orbit-run-"));
    const executable = path.join(run.tempDir, process.platform === "win32" ? "program.exe" : "program");
    steps = [{ command: compiler, args: [sourcePath, "-o", executable] }, { command: executable, args: [] }];
  } else {
    unavailable(`Orbit cannot run ${extension || "this"} files yet.`);
  }
  emitExecution(event.sender, "orbit:execution-data", { id, stream: "system", data: `$ ${steps.map((step) => [step.command, ...step.args].join(" ")).join(" && ")}\r\n` });
  const runStep = (index) => {
    if (run.stopped) return finish(null, "stopped");
    const step = steps[index];
    const child = spawn(step.command, step.args, {
      cwd,
      env: createUntrustedChildEnvironment(),
      windowsHide: true
    });
    run.child = child;
    child.stdout.on("data", (data) => emitExecution(event.sender, "orbit:execution-data", { id, stream: "stdout", data: data.toString() }));
    child.stderr.on("data", (data) => emitExecution(event.sender, "orbit:execution-data", { id, stream: "stderr", data: data.toString() }));
    child.on("error", (error) => { emitExecution(event.sender, "orbit:execution-data", { id, stream: "stderr", data: `${error.message}\r\n` }); finish(1, "error"); });
    child.on("exit", (code) => { if (run.stopped) finish(null, "stopped"); else if (code === 0 && index + 1 < steps.length) runStep(index + 1); else finish(code ?? 1, code === 0 ? "completed" : "failed"); });
  };
  const finish = async (exitCode, status) => {
    if (!executionProcesses.has(id)) return;
    executionProcesses.delete(id);
    if (run.tempDir) await fs.rm(run.tempDir, { recursive: true, force: true }).catch(() => {});
    emitExecution(event.sender, "orbit:execution-exit", { id, exitCode, status });
  };
  setImmediate(() => runStep(0));
  return { id, path: relativePath };
}

function closeTerminal(id) {
  const session = terminalSessions.get(id);
  if (!session) return;
  terminalSessions.delete(id);
  for (const error of disposeTerminalSession(session)) {
    console.error("Terminal cleanup failed.", error);
  }
}

function workspaceStatePath() {
  return path.join(app.getPath("userData"), "workspace-state.json");
}

async function rememberWorkspace(workspace) {
  const key = process.platform === "win32" ? path.resolve(workspace.path).toLowerCase() : path.resolve(workspace.path);
  let workspaceId;
  await updateWorkspaceState(workspaceStatePath(), (state) => {
    workspaceId = state.workspaceIds[key] || randomUUID();
    const recent = [
      { path: workspace.path, name: workspace.name, openedAt: Date.now() },
      ...state.recent.filter((entry) => entry && entry.path !== workspace.path)
    ].slice(0, MAX_RECENT_WORKSPACES);
    return {
      ...state,
      recent,
      workspaceIds: { ...state.workspaceIds, [key]: workspaceId }
    };
  });
  return workspaceId;
}

async function loadWorkspace(rootPath) {
  stopAllExecutions();
  closeAllDebugSessions();
  const previousRoot = workspaceFiles.getRootOrNull();
  const workspace = await workspaceFiles.setRoot(rootPath);
  try {
    if (!previousRoot || path.resolve(previousRoot) !== path.resolve(rootPath)) {
      await lspManager.stopAll({ clearWorkspace: true });
    }
    const result = { ...workspace, tree: await workspaceFiles.listTree() };
    const agentWorkspaceId = await rememberWorkspace(result);
    return { ...result, agentWorkspaceId };
  } catch (error) {
    if (previousRoot) await workspaceFiles.setRoot(previousRoot);
    else workspaceFiles.clearRoot();
    throw error;
  }
}

function assertWorkspacePath(value) {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error("A workspace-relative file path is required.");
  }
}

function assertLspRenderer(event) {
  const frame = event.senderFrame;
  const productionFile = path.join(__dirname, "dist", "index.html");
  if (!frame || frame !== event.sender.mainFrame ||
      !isAppRendererUrl(frame.url, {
        developmentUrl: process.env.VITE_DEV_SERVER_URL,
        productionFile,
        productionUrl: productionRendererUrl
      })) {
    throw new Error("Language-server requests are only available to Orbit's trusted renderer.");
  }
}

function assertLspLanguage(language) {
  if (language !== "typescript" && language !== "python") {
    throw new Error("Orbit currently supports TypeScript and Python language servers.");
  }
}

function validateLspWorkspaceEdit(edit, workspaceRoot) {
  if (!edit || typeof edit !== "object" || Array.isArray(edit)) return;
  const validateUri = (uri) => {
    if (typeof uri !== "string" || !uri.startsWith("file:")) {
      throw new Error("Language-server edits must target local workspace files.");
    }
    let targetPath;
    try {
      targetPath = path.resolve(fileURLToPath(uri));
    } catch {
      throw new Error("Language-server returned an invalid file URI.");
    }
    const relative = path.relative(path.resolve(workspaceRoot), targetPath);
    if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
      throw new Error("Language-server edits cannot modify files outside the open workspace.");
    }
  };
  if (edit.changes && typeof edit.changes === "object" && !Array.isArray(edit.changes)) {
    for (const uri of Object.keys(edit.changes)) validateUri(uri);
  }
  if (Array.isArray(edit.documentChanges)) {
    for (const change of edit.documentChanges) {
      if (!change || typeof change !== "object") continue;
      if (change.textDocument?.uri) validateUri(change.textDocument.uri);
      else {
        if (change.uri) validateUri(change.uri);
        if (change.oldUri) validateUri(change.oldUri);
        if (change.newUri) validateUri(change.newUri);
      }
    }
  }
}

function expectedLspDocument(relativePath) {
  const extension = path.extname(relativePath).toLowerCase();
  const documents = {
    ".ts": { language: "typescript", languageId: "typescript" },
    ".tsx": { language: "typescript", languageId: "typescriptreact" },
    ".js": { language: "typescript", languageId: "javascript" },
    ".jsx": { language: "typescript", languageId: "javascriptreact" },
    ".mjs": { language: "typescript", languageId: "javascript" },
    ".cjs": { language: "typescript", languageId: "javascript" },
    ".py": { language: "python", languageId: "python" }
  };
  return documents[extension] ?? null;
}

function createWindow(rendererUrl) {
  const win = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 780,
    minHeight: 600,
    backgroundColor: "#181818",
    title: "Orbit",
    autoHideMenuBar: true,
    titleBarStyle: "hidden",
    titleBarOverlay: {
      color: "#181818",
      symbolColor: "#9a9a9a",
      height: 34
    },
    webPreferences: {
      preload: path.join(__dirname, "dist", "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.on("close", (event) => {
    if (approvedCloseWindows.has(win)) {
      approvedCloseWindows.delete(win);
      return;
    }
    event.preventDefault();
    win.webContents.send("orbit:close-request");
  });
  win.webContents.on("render-process-gone", (_event, details) => {
    void appendDiagnostic(diagnosticDirectory, "render-process-gone", details);
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  const productionEntry = path.join(__dirname, "dist", "index.html");
  const preventUntrustedNavigation = (event, url) => {
    if (!isAppRendererUrl(url, {
      developmentUrl: devUrl,
      productionFile: productionEntry,
      productionUrl: devUrl ? undefined : rendererUrl
    })) {
      event.preventDefault();
    }
  };
  win.webContents.on("will-navigate", preventUntrustedNavigation);
  win.webContents.on("will-redirect", preventUntrustedNavigation);
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadURL(rendererUrl);
  }

  win.on("maximize", () => {
    if (!win.isDestroyed()) {
      win.webContents.send("orbit:window-state", { isMaximized: true });
    }
  });

  win.on("unmaximize", () => {
    if (!win.isDestroyed()) {
      win.webContents.send("orbit:window-state", { isMaximized: false });
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url).catch((error) => {
        void appendDiagnostic(diagnosticDirectory, "external-link-open-failed", {
          message: error.message,
          origin: new URL(url).origin
        });
      });
    }
    return { action: "deny" };
  });

  return win;
}

ipcMain.handle("orbit:auth-configured", () => Boolean(authClient));
ipcMain.handle("orbit:auth-session", async () => {
  if (!authClient) throw new Error("Orbit authentication is not configured.");
  const result = await restoreSession(authClient);
  if (result.status !== "authenticated") return { user: null, expiresAt: null };
  const expiresAt = result.session.expiresAt instanceof Date
    ? result.session.expiresAt
    : new Date(result.session.expiresAt);
  if (!Number.isFinite(expiresAt.getTime())) {
    throw new Error("Better Auth returned an invalid session expiration.");
  }
  return {
    user: sanitizeAuthUser(result.user),
    expiresAt: expiresAt.toISOString()
  };
});
ipcMain.handle("orbit:auth-email", async (_event, mode, credentials) => {
  if (!authClient) throw new Error("Orbit authentication is not configured.");
  if (mode !== "sign-in" && mode !== "sign-up") {
    throw new Error("Choose sign in or account creation.");
  }
  if (!credentials || typeof credentials !== "object") {
    throw new Error("Enter your email and password.");
  }
  const email = typeof credentials.email === "string" ? credentials.email.trim() : "";
  const password = typeof credentials.password === "string" ? credentials.password : "";
  if (!email || !password) throw new Error("Enter your email and password.");
  if (mode === "sign-up" && password.length < 8) {
    throw new Error("Use a password with at least 8 characters.");
  }
  const name = typeof credentials.name === "string" && credentials.name.trim()
    ? credentials.name.trim()
    : email;
  const result = await authenticateWithEmail(authClient, mode, { email, password, name });
  return {
    status: result.status,
    user: sanitizeAuthUser(result.user)
  };
});
ipcMain.handle("orbit:auth-email-code-resend", async (_event, email) => {
  if (!authClient) throw new Error("Orbit authentication is not configured.");
  if (typeof email !== "string" || !email.trim()) throw new Error("Enter your email address.");
  await resendEmailVerificationCode(authClient, email.trim());
});
ipcMain.handle("orbit:auth-email-code-verify", async (_event, email, code) => {
  if (!authClient) throw new Error("Orbit authentication is not configured.");
  if (typeof email !== "string" || !email.trim() || typeof code !== "string" || !/^\d{6}$/.test(code.trim())) {
    throw new Error("Enter the 6-digit verification code sent to your email.");
  }
  const result = await verifyEmailWithCode(authClient, email.trim(), code.trim());
  return {
    status: result.status,
    user: sanitizeAuthUser(result.user)
  };
});

ipcMain.handle("orbit:app-info", () => ({
  name: "Orbit",
  version: app.getVersion(),
  platform: process.platform
}));
ipcMain.handle("orbit:diagnostics-read", (_event, limit) =>
  readDiagnostics(diagnosticDirectory, typeof limit === "number" ? limit : 100)
);

ipcMain.handle("orbit:workspace-open", async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const result = await dialog.showOpenDialog(win, {
    title: "Open Existing Project Folder",
    properties: ["openDirectory"]
  });
  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }
  return loadWorkspace(result.filePaths[0]);
});

ipcMain.handle("orbit:workspace-open-recent", async (_event, rootPath) => {
  if (typeof rootPath !== "string" || rootPath.length === 0) {
    throw new Error("A workspace path is required.");
  }
  return loadWorkspace(rootPath);
});

ipcMain.handle("orbit:workspace-create", async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const templateChoice = await dialog.showMessageBox(win, {
    type: "question",
    title: "Choose Project Template",
    message: "Create a workspace from a project template",
    buttons: ["Empty", "Python", "Node.js", "Web", "Cancel"],
    defaultId: 0,
    cancelId: 4
  });
  if (templateChoice.response === 4) return null;
  const templateIds = ["empty", "python", "node", "web"];
  const templateId = templateIds[templateChoice.response];
  const result = await dialog.showSaveDialog(win, {
    title: "Create Workspace Folder",
    buttonLabel: "Create",
    properties: ["createDirectory", "showOverwriteConfirmation"]
  });
  if (result.canceled || !result.filePath) return null;
  try {
    await fs.mkdir(result.filePath);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    const stats = await fs.stat(result.filePath);
    if (!stats.isDirectory()) throw new Error("A file already exists at that location.");
  }
  await initializeProjectTemplate(result.filePath, templateId);
  return loadWorkspace(result.filePath);
});

ipcMain.handle("orbit:project-templates", () => listProjectTemplates());
const extensionRoot = path.join(app.getPath("userData"), "extensions");

ipcMain.handle("orbit:extensions-list", () => discoverExtensions(extensionRoot));
ipcMain.handle("orbit:extensions-install", async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const result = await dialog.showOpenDialog(win, {
    title: "Choose an Extension Folder",
    properties: ["openDirectory"]
  });
  if (result.canceled || !result.filePaths[0]) return null;
  const approval = await dialog.showMessageBox(win, {
    type: "warning",
    title: "Approve Extension Installation",
    message: "Install this extension with the permissions declared in its manifest?",
    buttons: ["Cancel", "Install"],
    defaultId: 0,
    cancelId: 0
  });
  if (approval.response !== 1) return null;
  return installExtension(extensionRoot, result.filePaths[0], async () => true);
});
ipcMain.handle("orbit:extensions-remove", async (event, extensionId) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const approval = await dialog.showMessageBox(win, {
    type: "warning",
    title: "Approve Extension Removal",
    message: `Remove extension "${extensionId}"?`,
    buttons: ["Cancel", "Remove"],
    defaultId: 0,
    cancelId: 0
  });
  if (approval.response !== 1) return null;
  return removeExtension(extensionRoot, extensionId, async () => true);
});

ipcMain.handle("orbit:workspace-close", async () => {
  await lspManager.stopAll({ clearWorkspace: true });
  for (const id of terminalSessions.keys()) closeTerminal(id);
  stopAllExecutions();
  notebookKernels.closeAll();
  closeAllDebugSessions();
  workspaceFiles.clearRoot();
  await updateWorkspaceState(workspaceStatePath(), (state) => ({ ...state, session: null }));
});

ipcMain.handle("orbit:workspace-recent", async () => {
  const state = await readWorkspaceState(workspaceStatePath());
  return state.recent;
});

async function evaluateQuestionFile(question, relativePath, mode = "visible") {
  if (typeof relativePath !== "string" || !relativePath.trim()) {
    throw new Error("A workspace Python file is required for evaluation.");
  }
  const sourcePath = await workspaceFiles.resolveFile(relativePath);
  if (path.extname(sourcePath).toLowerCase() !== ".py") {
    throw new Error("Automated practical evaluation currently supports Python files only.");
  }
  const runtimes = await installedRuntimes();
  if (!runtimes.python) {
    throw new Error("Python was not found on PATH.");
  }
  const tests = [
    ...(question.visibleTests ?? []).map((test) => ({ ...test, visible: true })),
    ...(question.hiddenTests ?? []).map((test) => ({ ...test, visible: false }))
  ];
  if (!tests.length) {
    throw new Error("This question has no configured test cases.");
  }
  const normalizedRelative = relativePath.replaceAll("\\", "/").replace(/^\/+/, "");
  const copySiblings = normalizedRelative.includes("/");
  return evaluatePython({
    sourcePath,
    tests,
    pythonCommand: runtimes.python,
    copySiblings,
    mode,
    maxScore: question.marks ?? 0
  });
}

ipcMain.handle("orbit:practicals-read", async () => {
  const catalog = await readCatalog(app.getPath("userData"));
  return sanitizeCatalogForRenderer(catalog);
});
ipcMain.handle("orbit:practicals-write", async (_event, catalog) => {
  const saved = await writeCatalog(app.getPath("userData"), catalog, { preserveHiddenTests: true });
  return sanitizeCatalogForRenderer(saved);
});
ipcMain.handle("orbit:practicals-import", async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const picked = await dialog.showOpenDialog(win ?? undefined, {
    title: "Import Institution Practical Catalog",
    properties: ["openFile"],
    filters: [{ name: "JSON Catalog", extensions: ["json"] }]
  });
  if (picked.canceled || !picked.filePaths[0]) return null;
  const rawText = await fs.readFile(picked.filePaths[0], "utf8");
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("The selected catalog file is not valid JSON.");
  }
  const saved = await importCatalog(app.getPath("userData"), parsed);
  return sanitizeCatalogForRenderer(saved);
});
ipcMain.handle("orbit:practicals-evaluate", async (_event, questionId, relativePath, options) => {
  await assertAuthenticatedSession(authClient);
  if (typeof questionId !== "string" || typeof relativePath !== "string") {
    throw new Error("Invalid practical evaluation request.");
  }
  const catalog = await readCatalog(app.getPath("userData"));
  const question = catalog.questions.find((item) => item.id === questionId);
  if (!question) throw new Error("The practical question was not found.");
  const mode = options && options.mode === "all" ? "all" : "visible";
  return evaluateQuestionFile(question, relativePath, mode);
});
ipcMain.handle("orbit:practicals-attempts", async () => readAttempts(app.getPath("userData")));
ipcMain.handle("orbit:practicals-report", async () => {
  const userData = app.getPath("userData");
  const [catalog, attempts] = await Promise.all([readCatalog(userData), readAttempts(userData)]);
  return {
    attempts,
    report: buildPerformanceReport(attempts, sanitizeCatalogForRenderer(catalog))
  };
});
ipcMain.handle("orbit:practicals-submit", async (_event, submission) => {
  await assertAuthenticatedSession(authClient);
  if (!submission || typeof submission.questionId !== "string") {
    throw new Error("Invalid practical submission.");
  }
  const userData = app.getPath("userData");
  const catalog = await readCatalog(userData);
  const question = catalog.questions.find((item) => item.id === submission.questionId);
  if (!question) throw new Error("The practical question was not found.");
  const examination = catalog.examinations.find((item) => item.id === question.examinationId);
  const course = catalog.courses.find((item) => item.id === examination?.courseId);
  const reason = submission.reason === "time-expired" ? "time-expired" : "confirmed";
  const durationSeconds = Number.isFinite(Number(submission.durationSeconds))
    ? Math.max(0, Math.round(Number(submission.durationSeconds)))
    : 0;
  const startedAt = typeof submission.startedAt === "string" ? submission.startedAt : undefined;

  let evaluation = null;
  let evaluationNote = "";
  try {
    evaluation = await evaluateQuestionFile(question, submission.relativePath, "all");
  } catch (error) {
    if (reason !== "time-expired") throw error;
    evaluationNote = error instanceof Error ? error.message : "Automated evaluation was unavailable at time expiry.";
  }

  const maxScore = Number(question.marks ?? 0);
  const score = evaluation ? evaluation.score : 0;
  const visiblePassed = evaluation?.visiblePassed ?? 0;
  const visibleTotal = evaluation?.visibleTotal ?? (question.visibleTests?.length ?? 0);
  const hiddenPassed = evaluation?.hiddenPassed ?? 0;
  const hiddenTotal = evaluation?.hiddenTotal ?? (question.hiddenTests?.length ?? 0);
  const passed = evaluation?.passed ?? 0;
  const total = evaluation?.total ?? (visibleTotal + hiddenTotal);
  const results = evaluation?.results ?? [];
  const status = !evaluation ? "ungraded" : passed === total && total > 0 ? "graded" : "partial";
  const feedback = generateFeedback({
    results,
    status,
    visiblePassed,
    visibleTotal,
    hiddenPassed,
    hiddenTotal,
    reason,
    note: evaluationNote
  });

  const attempt = await recordAttempt(userData, {
    questionId: question.id,
    questionTitle: question.title,
    examinationId: examination?.id ?? question.examinationId,
    examinationTitle: examination?.title ?? "",
    courseId: course?.id ?? "",
    courseTitle: course?.title ?? "",
    topic: question.topic ?? "General",
    level: question.level ?? "Beginner",
    startedAt,
    durationSeconds,
    score,
    maxScore,
    passed,
    total,
    visiblePassed,
    visibleTotal,
    hiddenPassed,
    hiddenTotal,
    reason,
    status,
    results,
    feedback
  });
  const attempts = await readAttempts(userData);
  return {
    attempt,
    report: buildPerformanceReport(attempts, sanitizeCatalogForRenderer(catalog))
  };
});

ipcMain.handle("orbit:workspace-session-save", async (_event, session) => {
  if (!session || typeof session !== "object") return;
  await updateWorkspaceState(workspaceStatePath(), (state) => ({ ...state, session }));
});

ipcMain.handle("orbit:workspace-session-restore", async () => {
  const state = await readWorkspaceState(workspaceStatePath());
  if (!state.session?.workspacePath) return null;
  const workspace = await loadWorkspace(state.session.workspacePath);
  return { workspace, session: state.session };
});

ipcMain.handle("orbit:workspace-tree", async () => workspaceFiles.listTree());
ipcMain.handle("orbit:workspace-language-files", async () => workspaceFiles.readLanguageFiles());
ipcMain.handle("orbit:workspace-file-uri", async (event, relativePath) => {
  assertLspRenderer(event);
  assertWorkspacePath(relativePath);
  return pathToFileURL(await workspaceFiles.resolveFile(relativePath)).href;
});
ipcMain.handle("orbit:lsp-statuses", (event) => {
  assertLspRenderer(event);
  return lspManager.statuses();
});
ipcMain.handle("orbit:lsp-start", async (event, language) => {
  assertLspRenderer(event);
  assertLspLanguage(language);
  return lspManager.start(language, event.sender.id);
});
ipcMain.handle("orbit:lsp-restart", async (event, language) => {
  assertLspRenderer(event);
  assertLspLanguage(language);
  return lspManager.restart(language, event.sender.id);
});
ipcMain.handle("orbit:lsp-stop", async (event, language) => {
  assertLspRenderer(event);
  assertLspLanguage(language);
  return lspManager.stop(language, event.sender.id);
});
ipcMain.handle("orbit:lsp-document-open", async (event, registration) => {
  assertLspRenderer(event);
  if (!registration || typeof registration !== "object" || Array.isArray(registration)) {
    throw new Error("A language-server document registration is required.");
  }
  const { language, relativePath, languageId, text } = registration;
  assertLspLanguage(language);
  assertWorkspacePath(relativePath);
  if (typeof text !== "string" || Buffer.byteLength(text, "utf8") > 4 * 1024 * 1024) {
    throw new Error("The document is too large to send to a language server.");
  }
  const expected = expectedLspDocument(relativePath);
  if (!expected || expected.language !== language || expected.languageId !== languageId) {
    throw new Error("The document language does not match its file type.");
  }
  const status = await lspManager.start(language, event.sender.id);
  if (status.state !== "ready") throw new Error(status.message);
  const uri = pathToFileURL(await workspaceFiles.resolveFile(relativePath)).href;
  const handle = randomUUID();
  const opened = lspManager.openDocument({
    handle,
    ownerId: event.sender.id,
    language,
    relativePath,
    uri,
    languageId,
    text
  });
  return { handle, ...opened };
});
ipcMain.handle("orbit:lsp-document-change", (event, handle, text) => {
  assertLspRenderer(event);
  return lspManager.changeDocument(handle, event.sender.id, text);
});
ipcMain.handle("orbit:lsp-document-save", (event, handle) => {
  assertLspRenderer(event);
  return lspManager.saveDocument(handle, event.sender.id);
});
ipcMain.handle("orbit:lsp-document-close", (event, handle) => {
  assertLspRenderer(event);
  return lspManager.closeDocument(handle, event.sender.id);
});
ipcMain.handle("orbit:lsp-request", async (event, language, handle, requestId, method, params) => {
  assertLspRenderer(event);
  assertLspLanguage(language);
  const result = await lspManager.request({ handle, ownerId: event.sender.id, language, requestId, method, params });
  if (method === "textDocument/rename") {
    validateLspWorkspaceEdit(result, workspaceFiles.getRoot());
  } else if (method === "textDocument/codeAction" && Array.isArray(result)) {
    for (const action of result) validateLspWorkspaceEdit(action?.edit, workspaceFiles.getRoot());
  }
  return result;
});
ipcMain.handle("orbit:lsp-request-cancel", (event, requestId) => {
  assertLspRenderer(event);
  return lspManager.cancelRequest(event.sender.id, requestId);
});
ipcMain.handle("orbit:workspace-config-read", async () => readProjectConfig(workspaceFiles.getRoot()));
ipcMain.handle("orbit:workspace-config-write", async (_event, config) => writeProjectConfig(workspaceFiles.getRoot(), config));
ipcMain.handle("orbit:workspace-profiles", async () => listWorkspaceProfiles(workspaceFiles.getRoot()));
ipcMain.handle("orbit:workspace-project-context", async (_event, query) => {
  const context = await workspaceFiles.getProjectContext(query);
  const root = workspaceFiles.getRoot();
  const memory = await readProjectMemory(projectMemoryDirectory, root);
  if (!memory.length) return context;
  return {
    ...context,
    content: `${context.content}\n\n## Persistent project memory\n${memory.map((entry) => `- ${entry}`).join("\n")}`.slice(0, 19000)
  };
});
ipcMain.handle("orbit:project-memory-read", async () => {
  const root = workspaceFiles.getRoot();
  return readProjectMemory(projectMemoryDirectory, root);
});
ipcMain.handle("orbit:project-memory-add", async (_event, entry) => {
  const root = workspaceFiles.getRoot();
  return appendProjectMemory(projectMemoryDirectory, root, entry);
});
ipcMain.handle("orbit:project-memory-clear", async () => {
  const root = workspaceFiles.getRoot();
  await clearProjectMemory(projectMemoryDirectory, root);
  return [];
});
ipcMain.handle("orbit:workspace-image", async (_event, relativePath) => workspaceFiles.readImage(relativePath));
ipcMain.handle("orbit:clipboard-read-text", () => clipboard.readText());
ipcMain.handle("orbit:ai-providers", async () => (await getAIService()).getAvailableProviders());
ipcMain.handle("orbit:ai-provider-configs", async () => (await getAIService()).getProviderConfigs());
ipcMain.handle("orbit:ai-models", async (_event, providerId) => (await getAIService()).listModels(providerId));
ipcMain.handle("orbit:ai-provider-config-set", async (_event, providerId, config) =>
  (await getAIService()).setProviderConfig(providerId, config)
);
ipcMain.handle("orbit:ai-api-key-set", async (_event, providerId, apiKey) =>
  (await getAIService()).setApiKey(providerId, apiKey)
);
ipcMain.handle("orbit:ai-api-key-remove", async (_event, providerId) =>
  (await getAIService()).removeApiKey(providerId)
);
ipcMain.handle("orbit:ai-conversations", async () => (await getAIService()).listConversations());
ipcMain.handle("orbit:ai-conversation-get", async (_event, conversationId) =>
  (await getAIService()).getConversation(conversationId)
);
ipcMain.handle("orbit:ai-conversation-create", async (_event, providerId) =>
  (await getAIService()).createConversation(providerId)
);
ipcMain.handle("orbit:ai-conversation-delete", async (_event, conversationId) =>
  (await getAIService()).deleteConversation(conversationId)
);
ipcMain.handle("orbit:ai-usage", async () => (await getAIService()).getUsage());
ipcMain.handle("orbit:ai-send-message", async (event, requestId, message) => {
  if (typeof requestId !== "string" || !/^[\w-]{1,128}$/.test(requestId)) {
    throw new Error("A valid AI request ID is required.");
  }
  const service = await getAIService();
  try {
    for await (const streamEvent of service.sendMessage(message || {})) {
      if (!event.sender.isDestroyed()) {
        event.sender.send("orbit:ai-stream-event", { requestId, ...streamEvent });
      }
    }
  } catch (error) {
    if (!event.sender.isDestroyed()) {
      event.sender.send("orbit:ai-stream-event", {
        requestId,
        type: "error",
        code: error.code || "AI_ERROR",
        message: error.message
      });
    }
    throw error;
  }
});
ipcMain.handle("orbit:agent-tasks", async (_event, before) => {
  const workspaceId = await getAgentWorkspaceId();
  const query = new URLSearchParams({ workspace_id: workspaceId, limit: "50" });
  if (before !== undefined) {
    if (typeof before !== "string" || Number.isNaN(Date.parse(before))) {
      throw new Error("A valid task-history cursor is required.");
    }
    query.set("before", before);
  }
  return requestAgentTask(`/tasks?${query}`);
});
ipcMain.handle("orbit:agent-task-get", async (_event, taskId) => {
  return getCurrentWorkspaceTask(taskId);
});
ipcMain.handle("orbit:agent-task-events", async (_event, taskId, after = 0) => {
  await getCurrentWorkspaceTask(taskId);
  if (!Number.isSafeInteger(after) || after < 0) throw new Error("A valid event cursor is required.");
  return requestAgentTask(`/tasks/${encodeURIComponent(taskId)}/events?after=${after}`);
});
ipcMain.handle("orbit:agent-task-events-subscribe", async (ipcEvent, taskId, after = 0) => {
  await getCurrentWorkspaceTask(taskId);
  if (!Number.isSafeInteger(after) || after < 0) throw new Error("A valid event cursor is required.");
  const key = `${ipcEvent.sender.id}:${taskId}`;
  agentEventStreams.get(key)?.abort();
  const controller = new AbortController();
  agentEventStreams.set(key, controller);
  let cursor = after;
  void (async () => {
    try {
      while (!controller.signal.aborted) {
        await getAgentServiceClient().streamEvents(
          `/tasks/${encodeURIComponent(taskId)}/events/stream`,
          {
            after: cursor,
            signal: controller.signal,
            onEvent: (event) => {
              cursor = Math.max(cursor, event.id);
              if (!ipcEvent.sender.isDestroyed()) {
                ipcEvent.sender.send("orbit:agent-task-event", event);
              }
            }
          }
        );
        if (!controller.signal.aborted) await new Promise((resolve) => setTimeout(resolve, 100));
      }
    } catch (error) {
      if (!controller.signal.aborted && !ipcEvent.sender.isDestroyed()) {
        ipcEvent.sender.send("orbit:agent-task-event", {
          id: cursor,
          task_id: taskId,
          event_type: "task.activity_stream_error",
          payload: { task_id: taskId, message: error.message },
          created_at: new Date().toISOString()
        });
      }
    } finally {
      if (agentEventStreams.get(key) === controller) agentEventStreams.delete(key);
    }
  })();
});
ipcMain.handle("orbit:agent-task-events-unsubscribe", async (ipcEvent, taskId) => {
  assertAgentUUID(taskId, "task ID");
  const key = `${ipcEvent.sender.id}:${taskId}`;
  agentEventStreams.get(key)?.abort();
  agentEventStreams.delete(key);
});
ipcMain.handle("orbit:agent-task-create", async (_event, submission) => {
  if (!submission || typeof submission !== "object") throw new Error("A task request is required.");
  assertAgentUUID(submission.requestId, "request ID");
  assertAgentModel(submission.modelId);
  if (!AGENT_WORKFLOW_IDS.has(submission.workflow)) throw new Error("Choose a supported agent workflow.");
  if (typeof submission.prompt !== "string" || !submission.prompt.trim()) throw new Error("A task prompt is required.");
  if (typeof submission.context !== "string") throw new Error("Task context must be text.");
  const workspaceId = await getAgentWorkspaceId();
  const providerCredential = await getAgentCredential();
  return requestAgentTask("/tasks", {
    method: "POST",
    body: {
      request_id: submission.requestId,
      workspace_id: workspaceId,
      prompt: submission.prompt,
      context: submission.context,
      workflow: submission.workflow,
      provider_id: "openrouter",
      model_id: submission.modelId,
      provider_credential: providerCredential
    }
  });
});
ipcMain.handle("orbit:agent-task-message", async (_event, taskId, submission) => {
  await getCurrentWorkspaceTask(taskId);
  if (!submission || typeof submission !== "object") throw new Error("A task message is required.");
  assertAgentUUID(submission.requestId, "request ID");
  assertAgentModel(submission.modelId);
  if (typeof submission.content !== "string" || !submission.content.trim()) throw new Error("A follow-up message is required.");
  if (typeof submission.context !== "string") throw new Error("Message context must be text.");
  if (!AGENT_WORKFLOW_IDS.has(submission.workflow)) throw new Error("Choose a supported agent workflow.");
  const providerCredential = await getAgentCredential();
  return requestAgentTask(`/tasks/${encodeURIComponent(taskId)}/messages`, {
    method: "POST",
    body: {
      request_id: submission.requestId,
      provider_id: "openrouter",
      model_id: submission.modelId,
      content: submission.content,
      context: submission.context,
      workflow: submission.workflow,
      provider_credential: providerCredential
    }
  });
});
ipcMain.handle("orbit:agent-task-cancel", async (_event, taskId) => {
  await getCurrentWorkspaceTask(taskId);
  return requestAgentTask(`/tasks/${encodeURIComponent(taskId)}/cancel`, { method: "POST" });
});
ipcMain.handle("orbit:agent-task-resume", async (_event, taskId, requestId) => {
  await getCurrentWorkspaceTask(taskId);
  assertAgentUUID(requestId, "request ID");
  const providerCredential = await getAgentCredential();
  return requestAgentTask(`/tasks/${encodeURIComponent(taskId)}/attempts/${encodeURIComponent(requestId)}/resume`, {
    method: "POST",
    body: { provider_credential: providerCredential }
  });
});
ipcMain.handle("orbit:agent-task-retry", async (_event, taskId, previousRequestId, submission) => {
  await getCurrentWorkspaceTask(taskId);
  assertAgentUUID(previousRequestId, "request ID");
  if (!submission || typeof submission !== "object") throw new Error("A retry request is required.");
  assertAgentUUID(submission.requestId, "request ID");
  assertAgentModel(submission.modelId);
  const providerCredential = await getAgentCredential();
  return requestAgentTask(`/tasks/${encodeURIComponent(taskId)}/attempts/${encodeURIComponent(previousRequestId)}/retry`, {
    method: "POST",
    body: {
      request_id: submission.requestId,
      provider_id: "openrouter",
      model_id: submission.modelId,
      provider_credential: providerCredential,
      confirm_retry: submission.confirmRetry === true,
      confirm_unknown_outcome: submission.confirmUnknownOutcome === true
    }
  });
});
ipcMain.handle("orbit:agent-task-delete", async (_event, taskId) => {
  await getCurrentWorkspaceTask(taskId);
  return requestAgentTask(`/tasks/${encodeURIComponent(taskId)}`, { method: "DELETE" });
});
ipcMain.handle("orbit:agent-action-approve", async (_event, taskId, actionId) => {
  const action = await getCurrentWorkspaceAction(taskId, actionId);
  if (action.status !== "PROPOSED") throw new Error("This action is no longer awaiting approval.");
  return requestAgentTask(agentActionRoute(taskId, actionId, "/approve"), { method: "POST" });
});
ipcMain.handle("orbit:agent-action-reject", async (_event, taskId, actionId) => {
  const action = await getCurrentWorkspaceAction(taskId, actionId);
  if (action.status !== "PROPOSED") throw new Error("This action is no longer awaiting a decision.");
  return requestAgentTask(agentActionRoute(taskId, actionId, "/reject"), { method: "POST" });
});
ipcMain.handle("orbit:agent-action-start", async (_event, taskId, actionId) => {
  const action = await getCurrentWorkspaceAction(taskId, actionId);
  if (action.status !== "APPROVED") throw new Error("Approve this action before starting it.");
  return requestAgentTask(agentActionRoute(taskId, actionId, "/start"), { method: "POST" });
});
ipcMain.handle("orbit:agent-action-finish", async (_event, taskId, actionId, result) => {
  await getCurrentWorkspaceAction(taskId, actionId);
  if (!result || typeof result !== "object") throw new Error("An action result is required.");
  return reportAgentActionResult(taskId, actionId, result);
});
ipcMain.handle("orbit:agent-action-apply-files", async (_event, taskId, actionId) => {
  const action = await getCurrentWorkspaceAction(taskId, actionId);
  if (action.status !== "RUNNING" || action.kind !== "file_changes") {
    throw new Error("Only a running file-change action can be applied.");
  }
  const changes = action.payload.changes;
  if (!Array.isArray(changes)) throw new Error("The proposed file changes are invalid.");
  try {
    const applied = await workspaceFiles.applyChanges(changes.map((change) => ({
      path: change.path,
      operation: change.operation,
      originalContent: change.original_content ?? null,
      content: change.content
    })));
    return reportAgentActionResult(taskId, actionId, {
      status: "SUCCEEDED",
      detail: `Applied ${applied.length} reviewed file change${applied.length === 1 ? "" : "s"}.`
    });
  } catch (error) {
    await reportAgentActionResult(taskId, actionId, {
      status: "FAILED",
      detail: error.message
    });
    throw error;
  }
});
ipcMain.handle("orbit:agent-command-review", async (_event, taskId, actionId) => {
  return getAgentCommandReview(taskId, actionId);
});
ipcMain.handle("orbit:agent-command-run", async (event, taskId, actionId) => {
  await assertAuthenticatedSession(authClient);
  const action = await getCurrentWorkspaceAction(taskId, actionId);
  if (action.status !== "RUNNING" || action.kind !== "command") {
    throw new Error("Only a running, approved command action can be executed.");
  }
  let review;
  try {
    review = await getAgentCommandReview(taskId, actionId);
  } catch (error) {
    await reportAgentActionResult(taskId, actionId, {
      status: "FAILED",
      detail: `Command validation failed before execution: ${error.message}`
    });
    throw error;
  }
  const cwd = await workspaceFiles.resolveDirectory(review.cwd);
  const executionId = randomUUID();
  const child = spawn(review.command, {
    cwd,
    env: createUntrustedChildEnvironment(),
    shell: true,
    windowsHide: true
  });
  const run = {
    executionId,
    actionId,
    taskId,
    sender: event.sender,
    child,
    stdout: "",
    stderr: "",
    cancelRequested: false,
    finished: false,
    timedOut: false,
    timeout: undefined
  };
  agentCommandProcesses.set(executionId, run);
  run.timeout = setTimeout(() => {
    run.timedOut = true;
    void killAgentCommand(run);
  }, 10 * 60 * 1000);
  child.stdout.on("data", (chunk) => appendCommandOutput(run, "stdout", chunk));
  child.stderr.on("data", (chunk) => appendCommandOutput(run, "stderr", chunk));
  child.once("error", (error) => void finishAgentCommand(run, null, error));
  child.once("close", (code) => void finishAgentCommand(run, code, null));
  return executionId;
});
ipcMain.handle("orbit:agent-command-cancel", async (_event, taskId, actionId) => {
  const action = await getCurrentWorkspaceAction(taskId, actionId);
  const run = [...agentCommandProcesses.values()].find((item) =>
    item.taskId === taskId && item.actionId === actionId
  );
  if (!run) throw new Error("The command is no longer running.");
  if (action.status !== "RUNNING") throw new Error("The command action is no longer running.");
  await killAgentCommand(run);
});
ipcMain.handle("orbit:git-status", () => gitIntegration.getStatus());
ipcMain.handle("orbit:git-diff", (_event, relativePath, staged) =>
  gitIntegration.getDiff(relativePath, staged)
);
ipcMain.handle("orbit:git-stage", (_event, paths) => gitIntegration.stage(paths));
ipcMain.handle("orbit:git-unstage", (_event, paths) => gitIntegration.unstage(paths));
ipcMain.handle("orbit:git-commit", (_event, message) => gitIntegration.commit(message));
ipcMain.handle("orbit:git-create-branch", (_event, name) => gitIntegration.createBranch(name));
ipcMain.handle("orbit:git-switch-branch", (_event, name) => gitIntegration.switchBranch(name));
ipcMain.handle("orbit:git-branches", () => gitIntegration.getBranches());
ipcMain.handle("orbit:git-pull", () => gitIntegration.pull());
ipcMain.handle("orbit:git-push", () => gitIntegration.push());
ipcMain.handle("orbit:git-history", () => gitIntegration.getHistory());

ipcMain.handle("orbit:terminal-create", async (event, relativeCwd = "") => {
  await assertAuthenticatedSession(authClient);
  if (typeof relativeCwd !== "string") throw new Error("The terminal working directory is invalid.");
  const root = workspaceFiles.getRootOrNull();
  let cwd;
  if (root) {
    cwd = await workspaceFiles.resolveDirectory(relativeCwd);
  } else if (relativeCwd) {
    if (!path.isAbsolute(relativeCwd)) throw new Error("Choose an absolute terminal directory outside a workspace.");
    cwd = await fs.realpath(relativeCwd);
    if (!(await fs.stat(cwd)).isDirectory()) throw new Error("The terminal working directory must be a folder.");
  } else {
    cwd = app.getPath("home");
  }
  const shell = process.platform === "win32"
    ? path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
    : process.env.SHELL || "/bin/sh";
  const shellArgs = process.platform === "win32" ? ["-NoLogo"] : [];
  const processHandle = pty.spawn(shell, shellArgs, {
    name: "xterm-256color",
    cols: 80,
    rows: 24,
    cwd,
    env: { ...createUntrustedChildEnvironment(), TERM: "xterm-256color" }
  });
  const id = `terminal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const session = { process: processHandle, ownerId: event.sender.id, subscriptions: [], attached: false, outputBuffer: "" };
  terminalSessions.set(id, session);
  session.subscriptions.push(processHandle.onData((data) => {
    if (!session.attached) {
      session.outputBuffer = `${session.outputBuffer}${data}`.slice(-1_000_000);
    } else if (!event.sender.isDestroyed()) {
      event.sender.send("orbit:terminal-data", { id, data });
    }
  }));
  session.subscriptions.push(processHandle.onExit(({ exitCode, signal }) => {
    terminalSessions.delete(id);
    for (const subscription of session.subscriptions) subscription.dispose();
    if (!event.sender.isDestroyed()) event.sender.send("orbit:terminal-exit", { id, exitCode, signal });
  }));
  return { id, title: shell.split(/[\\/]/).pop() || "Terminal", cwd };
});

ipcMain.handle("orbit:terminal-start", (event, id) => {
  const session = terminalSessions.get(id);
  if (!session || session.ownerId !== event.sender.id) throw new Error("The terminal session is unavailable.");
  const output = session.outputBuffer;
  session.outputBuffer = "";
  return output;
});
ipcMain.on("orbit:terminal-attach", (event, id) => {
  const session = terminalSessions.get(id);
  if (!session || session.ownerId !== event.sender.id) return;
  session.attached = true;
  if (session.outputBuffer && !event.sender.isDestroyed()) {
    event.sender.send("orbit:terminal-data", { id, data: session.outputBuffer });
  }
  session.outputBuffer = "";
});

ipcMain.handle("orbit:terminal-select-cwd", async (event) => {
  const root = workspaceFiles.getRootOrNull() || app.getPath("home");
  const win = BrowserWindow.fromWebContents(event.sender);
  const result = await dialog.showOpenDialog(win, {
    title: "Select Terminal Working Directory",
    defaultPath: root,
    properties: ["openDirectory"]
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const selected = await fs.realpath(result.filePaths[0]);
  const workspaceRoot = workspaceFiles.getRootOrNull();
  if (!workspaceRoot) return { relativePath: selected, path: selected };
  const relative = path.relative(workspaceRoot, selected);
  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error("Terminal working directories must remain inside the open workspace.");
  }
  return { relativePath: relative.split(path.sep).join("/"), path: selected };
});

ipcMain.on("orbit:terminal-input", (event, id, data) => {
  const session = terminalSessions.get(id);
  if (session?.ownerId === event.sender.id && typeof data === "string" && data.length <= 65536) session.process.write(data);
});
ipcMain.on("orbit:terminal-resize", (event, id, cols, rows) => {
  const session = terminalSessions.get(id);
  if (session?.ownerId === event.sender.id && Number.isInteger(cols) && Number.isInteger(rows) && cols > 1 && rows > 1) session.process.resize(Math.min(cols, 500), Math.min(rows, 300));
});
ipcMain.handle("orbit:terminal-close", async (event, id) => {
  const session = terminalSessions.get(id);
  if (session?.ownerId === event.sender.id) closeTerminal(id);
});

ipcMain.handle("orbit:runtimes-detect", () => installedRuntimes());
ipcMain.handle("orbit:execution-run", async (event, relativePath, externalToken) => {
  await assertAuthenticatedSession(authClient);
  return startExecution(event, relativePath, externalToken);
});
ipcMain.handle("orbit:notebook-cell-run", async (event, relativePath, kernelId, code) => {
  await assertAuthenticatedSession(authClient);
  if (typeof code !== "string" || code.length > 1024 * 1024) {
    throw new Error("Notebook cells must contain less than 1 MB of source code.");
  }
  const sourcePath = await workspaceFiles.resolveFile(relativePath);
  if (path.extname(sourcePath).toLowerCase() !== ".ipynb") {
    throw new Error("Notebook cells can only run from an .ipynb file.");
  }
  const python = (await installedRuntimes()).python;
  if (!python) throw new Error("Python was not found on PATH.");
  return notebookKernels.execute({
    kernelId,
    ownerId: event.sender.id,
    cwd: workspaceFiles.getRoot(),
    command: python,
    env: createUntrustedChildEnvironment(),
    code
  });
});
ipcMain.handle("orbit:execution-stop", (event, id) => {
  const run = executionProcesses.get(id);
  if (run?.ownerId === event.sender.id) stopExecution(id);
});
ipcMain.on("orbit:execution-input", (event, id, data) => {
  const run = executionProcesses.get(id);
  if (run?.ownerId === event.sender.id && typeof data === "string" && data.length <= 65536 && run.child?.stdin?.writable) {
    run.child.stdin.write(data);
  }
});

ipcMain.handle("orbit:debug-start", async (event, relativePath) => {
  await assertAuthenticatedSession(authClient);
  const sourcePath = await workspaceFiles.resolveFile(relativePath);
  if (![".js", ".mjs", ".cjs"].includes(path.extname(sourcePath).toLowerCase())) {
    throw new Error("The built-in debugger currently supports JavaScript files.");
  }
  const id = `debug-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const adapter = createNodeDebugAdapter({
    sourcePath,
    cwd: workspaceFiles.getRoot(),
    onEvent: (dapEvent) => emitExecution(event.sender, "orbit:debug-event", { id, dapEvent }),
    onExit: () => debugSessions.delete(id)
  });
  debugSessions.set(id, { adapter, ownerId: event.sender.id });
  try {
    await adapter.ready;
  } catch (error) {
    debugSessions.delete(id);
    throw error;
  }
  return { id, path: relativePath };
});
ipcMain.handle("orbit:debug-request", async (event, id, request) => {
  const session = debugSessions.get(id);
  if (!session || session.ownerId !== event.sender.id) {
    throw new Error("The debug session is unavailable.");
  }
  return session.adapter.request(request);
});
ipcMain.handle("orbit:debug-stop", async (event, id) => {
  const session = debugSessions.get(id);
  if (session?.ownerId === event.sender.id) {
    debugSessions.delete(id);
    session.adapter.close();
  }
});

ipcMain.handle("orbit:workspace-search", async (_event, query, folder) =>
  workspaceFiles.search(query, folder)
);

ipcMain.handle("orbit:workspace-open-file", async (event) => {
  const root = workspaceFiles.getRoot();
  const win = BrowserWindow.fromWebContents(event.sender);
  const result = await dialog.showOpenDialog(win, {
    title: "Open File",
    defaultPath: root,
    properties: ["openFile"],
    filters: [{ name: "All Files", extensions: ["*"] }]
  });
  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }
  const relativePath = workspaceFiles.toRelativePath(result.filePaths[0]);
  return { path: relativePath, content: await workspaceFiles.readFile(relativePath) };
});

ipcMain.handle("orbit:standalone-open-file", async (event) => {
  const root = workspaceFiles.getRootOrNull();
  const win = BrowserWindow.fromWebContents(event.sender);
  const result = await dialog.showOpenDialog(win, {
    title: "Open File",
    defaultPath: root || app.getPath("documents"),
    properties: ["openFile"],
    filters: [{ name: "All Files", extensions: ["*"] }]
  });
  if (result.canceled || !result.filePaths[0]) return null;
  const filePath = await fs.realpath(result.filePaths[0]);
  const stats = await fs.stat(filePath);
  if (!stats.isFile()) throw new Error("The selected item is not a file.");
  if (stats.size > 5 * 1024 * 1024) throw new Error("Files larger than 5 MB cannot be opened in the editor.");
  const token = randomUUID();
  standaloneFiles.set(token, { path: filePath, ownerId: event.sender.id });
  return { path: filePath, content: await fs.readFile(filePath, "utf8"), token };
});

ipcMain.handle("orbit:standalone-create-file", async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const result = await dialog.showSaveDialog(win, {
    title: "Create File",
    defaultPath: path.join(app.getPath("documents"), "untitled.txt"),
    properties: ["showOverwriteConfirmation"]
  });
  if (result.canceled || !result.filePath) return null;
  await fs.writeFile(result.filePath, "", { flag: "wx" });
  const filePath = await fs.realpath(result.filePath);
  const token = randomUUID();
  standaloneFiles.set(token, { path: filePath, ownerId: event.sender.id });
  return { path: filePath, token };
});

ipcMain.handle("orbit:standalone-save-file", async (event, token, content) => {
  const opened = standaloneFiles.get(token);
  if (!opened || opened.ownerId !== event.sender.id || typeof content !== "string") {
    throw new Error("The standalone file is unavailable.");
  }
  await fs.writeFile(opened.path, content, "utf8");
});

ipcMain.handle("orbit:standalone-save-as", async (event, suggestedPath, content) => {
  if (typeof suggestedPath !== "string" || typeof content !== "string") {
    throw new Error("The file save request is invalid.");
  }
  const win = BrowserWindow.fromWebContents(event.sender);
  const result = await dialog.showSaveDialog(win, {
    title: "Save File As",
    defaultPath: path.isAbsolute(suggestedPath)
      ? suggestedPath
      : path.join(app.getPath("documents"), path.basename(suggestedPath)),
    properties: ["showOverwriteConfirmation"]
  });
  if (result.canceled || !result.filePath) return null;
  await fs.writeFile(result.filePath, content, "utf8");
  const filePath = await fs.realpath(result.filePath);
  const token = randomUUID();
  standaloneFiles.set(token, { path: filePath, ownerId: event.sender.id });
  return { path: filePath, token };
});

ipcMain.handle("orbit:workspace-read-file", async (_event, relativePath) => {
  assertWorkspacePath(relativePath);
  return workspaceFiles.readFile(relativePath);
});

ipcMain.handle("orbit:workspace-write-file", async (_event, relativePath, content) => {
  assertWorkspacePath(relativePath);
  const result = await workspaceFiles.writeFile(relativePath, content);
  lspManager.saveDocumentsForPath(relativePath, content);
  return result;
});
ipcMain.handle("orbit:workspace-apply-changes", async (_event, changes) => workspaceFiles.applyChanges(changes));

ipcMain.handle("orbit:workspace-save-as", async (event, suggestedPath, content) => {
  assertWorkspacePath(suggestedPath);
  const win = BrowserWindow.fromWebContents(event.sender);
  const root = workspaceFiles.getRoot();
  const suggestedAbsolutePath = path.join(root, ...suggestedPath.split("/"));
  const result = await dialog.showSaveDialog(win, {
    title: "Save File As",
    defaultPath: suggestedAbsolutePath,
    properties: ["showOverwriteConfirmation"]
  });
  if (result.canceled || !result.filePath) {
    return null;
  }
  const relativePath = workspaceFiles.toRelativePath(result.filePath);
  await workspaceFiles.writeFile(relativePath, content);
  return { path: relativePath };
});

ipcMain.handle("orbit:workspace-create-file", async (_event, relativePath) => {
  assertWorkspacePath(relativePath);
  return workspaceFiles.createFile(relativePath);
});

ipcMain.handle("orbit:workspace-create-folder", async (_event, relativePath) => {
  assertWorkspacePath(relativePath);
  return workspaceFiles.createFolder(relativePath);
});

ipcMain.handle(
  "orbit:workspace-rename",
  async (_event, oldRelativePath, newRelativePath) => {
    assertWorkspacePath(oldRelativePath);
    assertWorkspacePath(newRelativePath);
    return workspaceFiles.renameEntry(oldRelativePath, newRelativePath);
  }
);

ipcMain.handle("orbit:workspace-delete", async (_event, relativePath) => {
  assertWorkspacePath(relativePath);
  return workspaceFiles.deleteEntry(relativePath, path.join(app.getPath("userData"), "deleted-entries"));
});
ipcMain.handle("orbit:workspace-delete-undo", async (_event, token) => workspaceFiles.undoDelete(token));

ipcMain.on("orbit:window-control", (event, action) => {
  if (!ALLOWED_WINDOW_ACTIONS.has(action)) {
    return;
  }
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed()) {
    return;
  }
  if (action === "minimize") {
    win.minimize();
  } else if (action === "toggle-maximize") {
    if (win.isMaximized()) {
      win.unmaximize();
    } else {
      win.maximize();
    }
  } else if (action === "close") {
    win.close();
  }
});

ipcMain.on("orbit:allow-close", (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed()) {
    return;
  }
  approvedCloseWindows.add(win);
  win.close();
});

app.whenReady().then(async () => {
  let rendererUrl = process.env.VITE_DEV_SERVER_URL;
  if (!rendererUrl) {
    productionRendererServer = createRendererServer(path.join(__dirname, "dist"));
    rendererUrl = await productionRendererServer.listen();
    productionRendererUrl = rendererUrl;
  }
  createWindow(rendererUrl);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow(rendererUrl);
    }
  });
});

app.on("will-quit", () => {
  if (productionRendererServer) {
    void productionRendererServer.close().catch((error) => {
      console.error("Orbit renderer server shutdown failed.", error);
    });
  }
});

app.on("window-all-closed", () => {
  if (process.platform === "darwin") {
    void lspManager.stopAll({ clearWorkspace: true }).catch((error) => {
      console.error("Language-server shutdown failed.", error);
    });
  }
  for (const id of [...terminalSessions.keys()]) closeTerminal(id);
  stopAllExecutions();
  notebookKernels.closeAll();
  closeAllDebugSessions();
  agentServiceClient?.stop();
  if (process.platform !== "darwin") {
    app.quit();
  }
});

let lspShutdownPromise;
let lspShutdownComplete = false;
app.on("before-quit", (event) => {
  if (lspShutdownComplete) return;
  event.preventDefault();
  if (!lspShutdownPromise) {
    lspShutdownPromise = lspManager.stopAll({ clearWorkspace: true })
      .catch((error) => console.error("Language-server shutdown failed.", error))
      .finally(() => {
        lspShutdownComplete = true;
        app.quit();
      });
  }
});
