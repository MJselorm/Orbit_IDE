const fs = require("node:fs/promises");
const path = require("node:path");

function assertWorkspaceRoot(rootPath) {
  if (typeof rootPath !== "string" || !rootPath) throw new Error("A workspace root is required.");
  return path.resolve(rootPath);
}

async function readProjectConfig(rootPath) {
  const root = assertWorkspaceRoot(rootPath);
  try {
    const parsed = JSON.parse(await fs.readFile(path.join(root, ".orbit.json"), "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Project configuration must be a JSON object.");
    }
    return parsed;
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}

async function writeProjectConfig(rootPath, config) {
  const root = assertWorkspaceRoot(rootPath);
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new Error("Project configuration must be a JSON object.");
  }
  await fs.writeFile(path.join(root, ".orbit.json"), JSON.stringify(config, null, 2) + "\n", {
    encoding: "utf8",
    mode: 0o600,
    flag: "wx"
  }).catch(async (error) => {
    if (error.code !== "EEXIST") throw error;
    await fs.writeFile(path.join(root, ".orbit.json"), JSON.stringify(config, null, 2) + "\n", "utf8");
  });
  return config;
}

async function listWorkspaceProfiles(rootPath) {
  const config = await readProjectConfig(rootPath);
  return Array.isArray(config.profiles)
    ? config.profiles.filter((profile) => profile && typeof profile === "object")
    : [];
}

module.exports = { listWorkspaceProfiles, readProjectConfig, writeProjectConfig };
