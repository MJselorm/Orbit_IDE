const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");

function workspaceKey(rootPath) {
  return createHash("sha256").update(path.resolve(rootPath).toLowerCase()).digest("hex");
}

function memoryPath(storageRoot, rootPath) {
  return path.join(storageRoot, `${workspaceKey(rootPath)}.json`);
}

async function readProjectMemory(storageRoot, rootPath) {
  try {
    const parsed = JSON.parse(await fs.readFile(memoryPath(storageRoot, rootPath), "utf8"));
    if (!parsed || !Array.isArray(parsed.entries)) return [];
    return parsed.entries
      .filter((entry) => typeof entry === "string")
      .slice(-50)
      .map((entry) => entry.slice(0, 4000));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

async function appendProjectMemory(storageRoot, rootPath, entry) {
  if (typeof entry !== "string" || !entry.trim()) {
    throw new Error("A project-memory entry is required.");
  }
  await fs.mkdir(storageRoot, { recursive: true });
  const target = memoryPath(storageRoot, rootPath);
  const entries = await readProjectMemory(storageRoot, rootPath);
  entries.push(entry.trim().slice(0, 4000));
  await fs.writeFile(target, JSON.stringify({ entries: entries.slice(-50) }, null, 2), {
    encoding: "utf8",
    mode: 0o600
  });
  return entries.slice(-50);
}

async function clearProjectMemory(storageRoot, rootPath) {
  await fs.rm(memoryPath(storageRoot, rootPath), { force: true });
}

module.exports = { appendProjectMemory, clearProjectMemory, readProjectMemory, workspaceKey };
