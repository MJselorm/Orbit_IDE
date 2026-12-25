const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const DEFAULT_STATE = { recent: [], session: null, workspaceIds: {} };
const updateQueues = new Map();

function normalizeWorkspaceState(state) {
  if (!state || typeof state !== "object" || Array.isArray(state)) {
    return { ...DEFAULT_STATE };
  }
  return {
    recent: Array.isArray(state.recent) ? state.recent : [],
    session: state.session && typeof state.session === "object" && !Array.isArray(state.session)
      ? state.session
      : null,
    workspaceIds: state.workspaceIds && typeof state.workspaceIds === "object" && !Array.isArray(state.workspaceIds)
      ? state.workspaceIds
      : {}
  };
}

async function readWorkspaceState(statePath) {
  try {
    return normalizeWorkspaceState(JSON.parse(await fs.readFile(statePath, "utf8")));
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) {
      return { ...DEFAULT_STATE };
    }
    throw error;
  }
}

async function writeWorkspaceStateAtomically(statePath, state) {
  await fs.mkdir(path.dirname(statePath), { recursive: true });
  const temporaryPath = `${statePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporaryPath, `${JSON.stringify(state, null, 2)}\n`, {
      encoding: "utf8",
      mode: 0o600
    });
    await fs.rename(temporaryPath, statePath);
  } catch (error) {
    try {
      await fs.unlink(temporaryPath);
    } catch (cleanupError) {
      if (cleanupError.code !== "ENOENT") throw cleanupError;
    }
    throw error;
  }
}

function updateWorkspaceState(statePath, update) {
  if (typeof update !== "function") {
    return Promise.reject(new Error("A workspace-state update function is required."));
  }

  const key = path.resolve(statePath);
  const previous = updateQueues.get(key) || Promise.resolve();
  const operation = previous.then(async () => {
    const current = await readWorkspaceState(statePath);
    const next = normalizeWorkspaceState(await update(current));
    await writeWorkspaceStateAtomically(statePath, next);
    return next;
  });
  const queuedOperation = operation.catch(() => {});
  updateQueues.set(key, queuedOperation);
  void queuedOperation.finally(() => {
    if (updateQueues.get(key) === queuedOperation) updateQueues.delete(key);
  });
  return operation;
}

module.exports = {
  normalizeWorkspaceState,
  readWorkspaceState,
  updateWorkspaceState,
  writeWorkspaceStateAtomically
};
